# 技術設計 — factory-settings

## 1. Overview

控制台第一次直接寫 `.factory/factory.json`。這一筆加四件事：

- 讀 `gates.json` 與 `factory.json`，算出「現在實際的設定」與「一筆任務實際生效的五格」。
- 一個新事件：commit `factory.json` 到預設分支，只改 `dispatch.gates` 與 `dispatch.parallel`。
- 任務上的套餐標籤與 `fac-gate-reviewed` 兩個事件，以及新任務可以帶套餐標籤。
- 設定畫面、任務頁的套餐卡、新任務視窗的一句話、決定頁的「看過了」，與改鬆的嚴重性提醒。

派工那一半已完成，不在這裡。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 設定顯示現在實際的樣子，含舊的 `dispatch.autopilot` | 改 `gates.json`、改 `dispatch.autopilot`、改 `factory.json` 其他欄位 |
| 儲存是一個 commit，只動兩個欄位 | 開 PR、環境變數、本機設定檔 |
| 改鬆先看嚴重性 | 手機上改設定、修改歷史、一次改多筆任務 |
| 審查那一格停下來有「看過了」 | 改派工怎麼讀、怎麼判 |

## 3. Boundary Commitments

| # | Boundary | 做完之後是一個可以獨立完成的單位 |
|---|---|---|
| 1 | 設定的讀與解讀 | 型別、解讀函式、`GET` 路由、初始資料與預覽情境。沒有畫面 |
| 2 | 寫入設定 | 新事件 `commitFactoryJson` 與路由。沒有畫面 |
| 3 | 單一任務的套餐與看過了 | 兩個標籤事件、`createTask` 可帶套餐標籤、任務實際生效五格的計算、待決定判法 |
| 4 | 設定畫面與嚴重性提醒 | 設定裡的最大工人數量與套餐、舊 autopilot 提示、改鬆提醒元件 |
| 5 | 任務頁、新任務視窗、決定頁 | 套餐卡、新任務那一句話、「看過了」鈕 |
| 6 | 白話規格 | `SPEC.md` 兩處 |

依賴：2、3 在 1 之後。4 在 1、2 之後。5 在 1、3、4 之後（用 4 的提醒元件）。6 在 4 之後。

## 4. Architecture

```mermaid
flowchart LR
  G[gates.json] --> R[讀與解讀]
  F[factory.json] --> R
  R --> S[GateSettings]
  S --> UI[設定與任務畫面]
  UI --> W[commitFactoryJson]
  UI --> L[套餐標籤與看過了]
  W --> F
  L --> I[GitHub 任務標籤]
```

| 元素 | 說明 |
|---|---|
| 讀與解讀 | server 端，走既有的讀取來源與快取。前端只拿算好的 `GateSettings` |
| 寫入 | 走事件寫入層（`writer.ts`）。憑證只在 server |
| 提醒 | 前端判斷要不要跳，server 在寫入前再判一次「值合法」，不信前端 |

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/shared/model.ts` | 加 `GateSettings`、`GateCell`、`EffectiveGates` | 1 |
| `src/server/settings/gates.ts` | 新增。解讀 `gates.json` 與 `factory.json`、舊 autopilot 對照、套餐比對 | 1 |
| `src/server/routes/read.ts` | 加 `GET /api/settings` | 1 |
| `src/server/source/types.ts`、`github.ts`、`seed.ts` | `ReadSource` 加讀預設分支上的 `.factory/gates.json` 與 `.factory/factory.json`（含 sha） | 1 |
| `seed/factory/gates.json`、`seed/factory/factory-*.json`、`seed/issues.json` | 新增三種 `factory.json`；加審查停的任務、帶套餐標籤的主任務與子任務 | 1 |
| `.factory/contract.json` | 改 `preview.scenarios`（任務內文要寫明） | 1 |
| `scripts/seed-verify.*` | 檢查上面涵蓋 | 1 |
| `src/server/events/writer.ts` | 加 `commitFactoryJson`、`setGateLabel`、`markReviewed`；`createTask` 加選填 `labels` | 2、3 |
| `src/server/events/factoryJson.ts` | 新增。只改兩個欄位的純函式 | 2 |
| `src/server/routes/actions.ts` | 加三條動作路由 | 2、3 |
| `src/server/settings/effective.ts` | 新增。一筆任務實際生效的五格與來源 | 3 |
| `src/web/decide/queue.ts` | 待決定判法加審查停的任務 | 3 |
| `src/web/settings/*` | 新增。設定內容、`GateRows`、`LoosenDialog` | 4 |
| `src/web/nav/SettingsMenu.tsx` | 把設定放進 #665 留的位置 | 4 |
| `src/web/detail/GateCard.tsx` | 新增。任務頁套餐卡 | 5 |
| `src/web/nav/NewTaskDialog.tsx`、`src/web/actions/NewTask.tsx` | 加那一句話與套餐選擇 | 5 |
| `src/web/decide/DecidePage.tsx` | 加「看過了」 | 5 |
| `SPEC.md` | 改兩處 | 6 |
| `docs/tech-spec.md` | 資料模型表加 `GateSettings`、事件數改十個 | 6 |

## 6. Components & Interfaces

### 6.1 設定的讀與解讀 — Full Block

```
GateCell     = "stop" | "auto" | "unreadable"
GateSettings = {
  status: "ok" | "unreadable"            // 讀不到 gates.json 或 factory.json 時 unreadable
  error?: string                         // 失敗的原因，原文
  gates: { id: string; name: string }[]  // 來自 gates.json，順序照檔
  presets: { id: string; name: string; label: string; gates: Record<id, "stop"|"auto"> }[]
  cells: Record<id, GateCell>
  preset: string | "custom" | "unreadable" // 五格等於哪個套餐
  parallel: number | null                // 沒有 dispatch.parallel 時 null
  legacy: null | { when: "all" | string[] } // 沒有 dispatch.gates 而有 dispatch.autopilot 時
  factory_sha: string                    // 打開時 factory.json 的 sha，儲存時帶回比對
  saveable: boolean                      // status ok 且沒有「讀不懂」
}
```

| 規則 | 對到 |
|---|---|
| 五格的名字、套餐、標籤只從 `gates.json` 讀，code 裡不出現 `requirements`、`engineer` 這些字面值 | R1.1 |
| 有 `dispatch.gates`：逐格讀，缺格或值不是 `stop`／`auto` 的那一格是 `unreadable`，`saveable` 為 false | R1.2、1.9 |
| 沒有 `dispatch.gates` 而有 `dispatch.autopilot`：`enabled` 為真且 `when === "all"` 取 autopilot 套餐，否則取工程師套餐；`when` 是陣列就設 `legacy.when` | R1.3、1.4 |
| 都沒有：取工程師套餐 | R1.5 |
| 比對：五格逐格等於某個套餐就回它的 id，否則 `custom`，有 `unreadable` 就 `unreadable` | R1.6 |
| `dispatch.parallel` 不是 1 以上整數時視為沒有，`parallel: null` | R1.7 |
| 兩個檔任一讀失敗：`status: "unreadable"`、`error` 寫原文，`cells` 不填預設值 | R1.8 |

「對到工程師與 autopilot 套餐」用 `gates.json` 的 `id` 查，不寫死名字：套餐表裡「全停」那一個與「全自動」那一個由 `gates` 的值找出來。找不到時 `status: "unreadable"`。

### 6.2 寫入設定 — Full Block

事件：`commitFactoryJson(ctx, { cells, parallel, sha })`

| 步驟 | 內容 | 對到 |
|---|---|---|
| 1 | 驗：五格的 key 恰好等於 `gates.json` 的 id；值只能是 `stop` 或 `auto`；`parallel` 是 1 到 32 的整數。任何一項不合就回失敗、不送 | R2.1、4.10 |
| 2 | 重讀預設分支上 `factory.json`，sha 不等於 `sha` 就回 `STALE`，並讓前端重讀 | R4.3 |
| 3 | `factoryJson.ts` 純函式 `patch(text, cells, parallel)`：只換 `dispatch.gates` 與 `dispatch.parallel`，其餘逐字保留 | R4.2、4.4 |
| 4 | `PUT contents`，`branch` 是預設分支，帶舊 sha | R4.1 |
| 5 | 失敗回 `failure(e)`（狀態碼與原文）；沒有憑證回「沒有憑證」 | R4.6、4.7 |

`patch` 的做法：用既有縮排與鍵順序解析，改兩個欄位，再序列化。**序列化之後把其他欄位與原檔深度比對，不相等就回失敗、不送**；原檔無法無損來回時（註解、特殊縮排）也回失敗並寫原因，不硬寫。`dispatch.gates` 不存在時加在 `dispatch` 底下，不動 `dispatch.autopilot`。

邊界：

- **落點。** 現有 `commitFile` 只准落在 `spec/<任務編號>`，不改。這是第八個事件，路徑固定為 `.factory/factory.json`、分支固定為預設分支，沒有任何參數能改路徑。這是這座控制台第一次寫預設分支，`writer.ts` 開頭「一共七個」同時改成十個。
- **只有這一個檔。** 路徑寫死，不收呼叫端傳的路徑。
- **預覽。** `seed` 模式沒有憑證，一律回「沒有憑證」。

### 6.3 單一任務的套餐與看過了 — Full Block

三個事件：

| 事件 | 簽名 | 行為 |
|---|---|---|
| `setGateLabel` | `{ issue, seen, add: presetLabel \| null }` | 套餐標籤族是 `gates.json` 四個 `label`。先貼新、再撕舊（沿用 `swapLabel` 的順序與半途失敗的訊息）。`add` 為 `null` 是「照預設」，只撕。任務已關掉就拒絕 |
| `markReviewed` | `{ issue }` | 只貼 `gates.json` 的 `reviewed_label`，不動其他標籤。任務已帶它就回成功不重貼 |
| `createTask` | 加選填 `labels: string[]` | 只收套餐標籤，其他一律拒絕；沒給就維持原本不帶標籤 |

實際生效的五格 `effective(task, settings, parent?)`：

| 順序 | 來源 | 顯示 |
|---|---|---|
| 1 | 任務自己帶的套餐標籤 | 「這一筆另外設的」 |
| 2 | 有主任務、自己沒有：主任務的套餐標籤 | 「沿用主任務」，不給改 |
| 3 | `GateSettings.cells` | 「整座工廠的預設」 |

多於一個套餐標籤時（不該發生）取 `gates.json` 順序的第一個，並在卡上寫「帶了兩個套餐標籤」。

待決定判法：任務開著、狀態標籤是 `fac-review-clean` 或 `fac-review-flagged`、`effective.review === "stop"`、沒有 `reviewed_label` → 進待決定。`review` 是 `auto` 時照原判法。

嚴重性判斷 `isLoosening(from, to)`：任何一格 `stop → auto` 就是改鬆。單一任務與新任務的 `from` 是**該任務現在實際生效的五格**（新任務是整座工廠的預設）。純函式，放在 `src/shared/`，前後端同一份。

### 6.4 設定畫面與嚴重性提醒 — Full Block（提醒）、Summary Only（其餘）

設定內容：最大工人數量一個數字欄、套餐五顆按鈕、五格各一列。舊 autopilot 提示放最上面。儲存按鈕旁固定寫「下一次排任務起生效」。

欄位來源：

| 畫面欄位 | 從哪來 |
|---|---|
| 套餐按鈕名稱與順序 | `GateSettings.presets` |
| 五格名字與順序 | `GateSettings.gates` |
| 五格現在的值、目前套餐名 | `GateSettings.cells`、`preset` |
| 最大工人數量 | `GateSettings.parallel` |
| 舊 autopilot 提示與標籤清單 | `GateSettings.legacy` |
| 照樣停的那幾項 | `gates.json` 的 `always_stop`（新增進 `GateSettings.always_stop`，屬 1） |
| 沒有憑證 | 既有 `Console.has_credential` |

`LoosenDialog`：props `{ released: GateCell 的清單, onConfirm, onCancel }`。只列被放掉的那幾格，每格一句代價：規格三格同一句、審查一句、證據一句（文字照 R5.2、5.3，放在前端一個常數表，key 是 `gates.json` 的 id，沒有 key 的格退回通用一句）。Esc 與取消不送出。照樣停的項目取自 `always_stop`。

儲存按鈕在 `saveable` 為 false、沒有改動、或最大工人數量欄不合法時是灰的。

### 6.5 任務頁、新任務視窗、決定頁 — Summary Only

任務頁套餐卡顯示 `effective` 的五格與來源，下面四顆套餐加「照預設」。子任務沿用時不給改，已關的任務不給改。每按一次只作用在這一筆（不變量 5）。

新任務視窗在內文下面寫「會原樣送出，之後由工人整理」，問「照預設／這筆另外設」，預設是「照預設」並寫出現在預設的名字；另外設時選四個套餐之一，比預設鬆就走提醒。

決定頁的「看過了」放在風險說明下面，旁邊寫它會貼 `fac-gate-reviewed`、派工下一次排任務時派驗證站。已帶標籤就不顯示。

畫面欄位來源：套餐卡與新任務視窗的欄位來自 `effective` 與 `GateSettings`；任務的主任務編號來自既有的 `Relations.parent`。「看過了」要的任務標籤來自既有 `Task` 的標籤清單。沒有新欄位要加。

### 6.6 白話規格 — Summary Only

`SPEC.md`「不做的事」那一條與核心能力加一條，文字照 R9。不變量一條不動。

## 7. Data Models

只加 6.1 的 `GateSettings`、`EffectiveGates { cells, source: "own"｜"parent"｜"default", multiple: boolean }`。不存任何狀態。

## 8. System Flows

```mermaid
sequenceDiagram
  participant W as 前端
  participant S as server
  participant H as GitHub
  W->>S: GET settings
  S->>H: 讀 gates.json、factory.json
  S-->>W: GateSettings 含 sha
  W->>W: 改鬆就跳提醒
  W->>S: 儲存 cells、parallel、sha
  S->>H: 重讀 sha、PUT 預設分支
  S-->>W: 成功或失敗原文
```

**會被反覆叫的東西：**

| 東西 | 多久一次 | 一次做多少事 |
|---|---|---|
| 設定打開 | 廠主打開時一次，不輪詢 | 讀兩個檔（各一次） |
| 待決定判法要 `GateSettings.cells` | 畫面開著，跟既有輪詢同一個節奏 | 讀快取，不另打請求；快取沿用既有條件式請求，檔沒變時不耗額度 |
| 儲存 | 廠主按一次 | 一次重讀加一次 PUT |
| 任務頁的 `effective` | 打開任務頁時一次 | 算已有的資料，不另打請求 |

兩個檔的讀取要掛進既有的讀取快取（`github-read-cache`）。輪詢不新增請求：以每分鐘一次的輪詢計，這兩個檔在檔沒變時是 0 次完整讀取、最多 2 次條件式請求。

## 9. Testing Strategy

| 測什麼 | 怎麼測 |
|---|---|
| 解讀 | `gates.ts` 單元測試，逐種情況：有 gates 等於套餐、有 gates 不等於、缺格、不認得的值、只有舊 autopilot（`all`、標籤清單、`enabled` 假）、都沒有、`parallel` 缺或非整數、讀失敗。清單從 `seed/` 讀，不寫死筆數 |
| `patch` | 其他欄位逐字不變：用 seed 的三種檔，比對改前改後除兩個欄位外完全相等；原檔無法無損來回時失敗 |
| 事件 | `commitFactoryJson`：路徑與分支固定、sha 變了不送、值不合法不送、沒憑證不送、失敗回原文。`setGateLabel`：同時只一個、照預設只撕、已關閉拒絕。`markReviewed`：只貼不動別的。`createTask`：只收套餐標籤 |
| 改鬆判斷 | `isLoosening` 表格測：改嚴不跳、只改工人數不跳、單一任務以實際生效為準 |
| 待決定 | review 停／自動 × clean／flagged × 有無 reviewed 標籤 |
| 畫面 | 套餐按鈕與五格連動、讀不懂不開放儲存、提醒只列被放掉的、Esc 不送出、成功文字不含「馬上生效」 |
| **請求預算** | 在測試裡開輪詢跑一段假時間，數 `factory.json` 與 `gates.json` 的完整讀取：檔沒變時 0 次；上限寫死，超過就紅。跑在 `commands.test` |
| 初始資料 | `npm run seed:verify` 檢查 R10.1、10.2 都涵蓋 |

## 10. Integration & Migration Notes

上線順序依第 3 節：1 → 2、3 → 4 → 5 → 6。每一塊合併時不改現有行為：讀取與事件是新增，畫面入口在 #665 留的位置，#665 沒合併前 4 不能開工（子任務 `--blocked-by` #665）。

預覽 `preview.scenarios` 登記：三種 `factory.json` 的切換，以及沒有憑證的儲存。切換方式由 1 決定（`seed/factory/` 下的檔案，網址參數選哪一個），寫進 `contract.json`。

## 11. Open Questions / Risks

| # | 風險 | 處理 |
|---|---|---|
| 1 | 控制台第一次寫預設分支。分支保護若擋直接 commit，儲存會失敗 | 失敗照 R4.6 顯示 GitHub 原文，不降級成 PR（R4.9）。寫入前在說明文字裡不假設有權限 |
| 2 | `factory.json` 若有註解或特殊格式，`patch` 無法無損來回 | 拒絕並寫原因，不硬寫。目前這座工廠的檔是純 JSON |
| 3 | `patch` 每次 commit 也會觸發 CI 與自動更新 | 只改 `.factory/`，既有的「只差 `specs/`、`docs/`」判斷不涵蓋它，會多換一次版。可接受 |
| 4 | 嚴重性的文字目前寫在前端常數表 | 若 `gates.json` 之後加格，沒有 key 的格走通用一句，不會壞 |
| 5 | 派工與控制台對「讀不懂」的判斷若不同 | 控制台保守，不開放儲存，要廠主看檔 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1–1.9 | 6.1 |
| R2.1–2.2 | 6.2 步驟 1、6.4 儲存按鈕 |
| R2.3–2.4 | 6.2 步驟 3、6.4 |
| R3.1–3.3 | 6.4 |
| R3.4 | 6.4（`always_stop`） |
| R4.1–4.10 | 6.2 |
| R5.1–5.8 | 6.3 `isLoosening`、6.4 `LoosenDialog` |
| R6.1–6.7 | 6.3、6.5 |
| R7.1–7.6 | 6.3 `createTask`、6.5 |
| R8.1–8.7 | 6.3 待決定判法與 `markReviewed`、6.5 |
| R9.1–9.3 | 6.6 |
| R10.1–10.4 | 5（seed、contract.json）、9 |

塊對不到驗收條件：無。
