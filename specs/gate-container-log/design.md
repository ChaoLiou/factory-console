# 設計文件 — gate-container-log

來源任務：#173。需求在 `requirements.md`，已核准，這一版沒有動它。

## 1. Overview

關卡決定頁的右欄，任務有狀況時多出一塊「容器有狀況」。它把已經有的東西擺到決定旁邊：容器與 log 用 `console-container` 的讀取與元件，「最後一輪失敗」用 `Task.line` 裡的動作紀錄。

動的地方：`src/shared/` 多一個判斷狀況的純函式、`src/web/` 多一個畫面元件、決定頁右欄掛上它、`seed/` 補情況。不動：server 路由、`src/server/docker/`、`ContainerCard`、`LogView`、`useContainers`、詳細頁的「容器」那一塊、`SPEC.md`、`.factory/` 底下任何檔案（`contract.json` 除外，見 G3）。

名詞：

| 詞 | 在這份設計的意思 |
|---|---|
| 狀況 | requirements Requirement 1 的三種：容器失敗、讀不到 Docker、第 N 輪失敗 |
| 決定頁 | #172（`gate-related-tasks`）擁有的關卡決定頁。**它現在還不存在** |

---

## 2. Goals / Non-Goals

**Goals**

- 三種狀況的判斷寫成一個純函式，每種情況都測得到
- 畫面直接用 `ContainerCard` 與 `useContainers`，不重寫 log 區
- 沒有狀況時整塊不出現
- 預覽涵蓋三種狀況與其他情況

**Non-Goals**

照 `requirements.md` 的「不包含」。這份設計另外不做：

- 新的 server 路由、新的型別欄位、新的 API。判斷所需的資料都已在 `ContainersResult` 與 `Task.line`
- 結束碼與「記憶體不夠」：沒有資料來源，見 requirements「要廠主回答」第 2 題，這一版採建議（a）
- 決定頁本身。那一頁在 #172，這一筆只交出一個可以放進右欄的元件

---

## 3. Boundary Commitments

| | Boundary | 一句話 | 深度 |
|---|---|---|---|
| G1 | 判斷狀況 | 純函式：容器結果加任務，得出有哪幾種狀況 | Full Block |
| G2 | 容器有狀況那一塊 | 畫面元件，用既有的卡與輪詢 | Full Block |
| G3 | 初始資料 | `seed/` 補情況、`seed:verify` 涵蓋、容許清單 | Summary Only |
| G4 | 掛上決定頁右欄 | 在「你的決定」下面放 G2 | Summary Only |

依賴順序：G1 → G2 → G3 → G4。G4 還要等 #172。

---

## 4. Architecture

```mermaid
flowchart LR
  T["Task（含動作紀錄）"] --> J["G1 判斷狀況"]
  H["useContainers（既有）"] --> J
  J --> V["G2 容器有狀況"]
  H --> V
  V --> P["決定頁右欄 G4"]
  H -->|"GET 任務編號"| R["既有路由"]
```

| 流程 | 說明 |
|---|---|
| 讀 | `useContainers(task.number)` 照舊，打既有的 `GET /api/tasks/:number/containers` |
| 判 | G1 拿讀到的結果與 `Task` 算出狀況清單，每次渲染重算，不存 |
| 畫 | 清單是空的，G2 回 `null`；否則畫框、每種狀況一行、容器卡、連結 |

資安：沒有新的碰資料路徑。沒有新 server 程式，沒有新憑證，沒有新按鈕。log 仍經 `console-container` 的遮憑證後才到瀏覽器，畫面仍用純文字。

---

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/shared/gate-alert.ts` | 新增：`gateAlerts(task, result)` 與型別 | G1 |
| `src/shared/gate-alert.test.ts` | 新增 | G1 |
| `src/web/gate/GateContainerAlert.tsx` | 新增：畫面。`GateContainerAlertView` 加外殼 | G2 |
| `src/web/gate/GateContainerAlert.test.tsx` | 新增 | G2 |
| `src/web/styles.css`（或既有放 `container-*` 樣式的檔案） | 改：紅色虛線框與兩三條規則 | G2 |
| `seed/containers.json` | 改：補任務的容器資料 | G3 |
| `seed/issues.json`、`seed/traces/` | 改：補在關卡上、帶不同動作紀錄的任務 | G3 |
| `scripts/seed-verify.mjs` | 改：檢查涵蓋 | G3 |
| `.factory/contract.json` | 改：`allowance` 確認含「跑了多久」與 log 時間欄；沒有就補。**任務內文要寫明改 `contract.json` 的 `preview.scenarios` 或 `allowance`** | G3 |
| #172 的決定頁右欄檔案 | 改：一行，放 `<GateContainerAlert task={task} />` | G4 |

`seed/issues.json` 與 `seed/traces/` 是 seed 的一部分，不是共用層。動它們的原因：Requirement 6 第 2 到 4 條要「在關卡上」的任務，且動作紀錄各不同。若 #172 已經在 seed 補了關卡上的任務，優先重用，不重複新增。

#172 的決定頁檔案名稱現在不知道。G4 開工時由實作站找到右欄的檔案。找不到右欄（#172 沒完成），G4 不開工。

`src/web/gate/` 是新目錄。若 #172 已建立決定頁用的目錄，放進同一個，不另開。

---

## 6. Components & Interfaces

### G1 判斷狀況 — Full Block

純函式，不碰 Docker、不碰網路、不讀時鐘。

| | |
|---|---|
| 函式 | `gateAlerts(task: Task, result: ContainersResult \| null): GateAlert[]` |
| `result` 是 `null` | 還沒讀到（`useContainers` 的 `loading`）。這時不判前兩種，只判第三種 |
| 回傳 | 陣列。空陣列表示沒有狀況。順序固定：容器失敗、讀不到 Docker、第 N 輪失敗 |

`GateAlert`：

| 種類 | 欄位 | 成立條件 | 對到 |
|---|---|---|---|
| `container-failed` | `names: string[]` | `result.status === "ok"` 且有 `state === "failed"` 的容器；`names` 是那些容器的 `name` | R1 第 1 條 |
| `docker-unreadable` | `reason: string` | `result.status === "unreadable"` | R1 第 2 條 |
| `round-failed` | `round: number`、`skill: string` | 見下 | R1 第 3、6、7 條 |

`round-failed` 的取法（沿用 `console-container` 的「最後一輪的結果」，同一個規則，不重寫另一種）：

| 情況 | 結果 |
|---|---|
| `task.line.stations` 沒有 `current` 為真的站 | 不成立，也不寫成功 |
| 那一站 `trace` 是 `null`，或 `rounds` 是空的 | 不成立（R1 第 7 條） |
| 最後一輪 `result` 是 `failure` | 成立。`round` 是 `rounds.length`，`skill` 是 `StationView.skill` |
| 最後一輪 `result` 是 `success` 或 `other` | 不成立。**不產出「成功」這種狀況** |

只看 `current` 那一站，所以別站的失敗不會算進來（R1 第 6 條）。

邊界條件：

| 情況 | 行為 |
|---|---|
| 讀 Docker 的結果是 `stale`（輪詢中某次失敗，保留舊畫面） | 當作 `docker-unreadable`，原因用 `stale`。**不把舊的當新的**，也不當成「沒有狀況」 |
| 三種同時成立 | 回三個，不只回一個（R1 第 4 條） |
| 三種都不成立 | 回 `[]`（R1 第 5 條） |
| 容器清單為空而 `status` 是 `ok` | 不產出前兩種 |

為了讓 `stale` 能傳進來，介面第二個參數的型別用 `useContainers` 的 `ContainersState`，不用裸的 `ContainersResult`。實作時把函式簽名寫成 `gateAlerts(task, state)`，`state` 是 `ContainersState`（`loading` 或 `loaded`）。上表的「`result` 是 `null`」就是 `loading`。

### G2 容器有狀況那一塊 — Full Block

位置：決定頁右欄，「你的決定」下面（R2 第 1 條）。

| 元件 | 做什麼 |
|---|---|
| `GateContainerAlert` | 外殼：呼叫 `useContainers(task.number)`，把狀態交給 View |
| `GateContainerAlertView({ task, state })` | 畫面本身。狀態由外面給，所以每一種都測得到。不放按鈕 |

View 先呼叫 `gateAlerts(task, state)`。回空就回 `null`：整塊不出現、不留空位（R1 第 5 條）。

由上而下：

| 區 | 內容 | 對到 |
|---|---|---|
| 標題 | 主標題「容器有狀況」，副標題放狀況種類，例如「容器失敗」、「讀不到 Docker」、「第 2 輪失敗」；同時成立就用「、」連起來 | R4 第 1 條 |
| 框 | 紅色虛線框，標題前有「✕」 | R4 第 2、3 條 |
| 來源說明 | 一行「來自 Docker，不是 GitHub」 | R3 第 3 條 |
| 狀況條 | 每一種成立的狀況一行：圖示、文字、說明。三種各有不同的圖示與文字，不只靠顏色 | R1 第 1 到 4 條，R4 第 3 條 |
| 容器卡 | 每個容器一張 `ContainerCard`（名稱、站、狀態、跑了多久、log） | R3 第 1、4 到 10 條 |
| 沒有容器 | 只有 `round-failed` 而容器清單空：不畫 log 區，寫「這一輪的容器已經不在，跑完的容器不留 log」 | R3 第 11 條 |
| 連結 | 「完整 log 與動作紀錄」，連到這一筆詳細頁的「容器」那一塊 | R2 第 4 條 |

狀況條的三句話：

| 種類 | 圖示與文字 | 說明 |
|---|---|---|
| `container-failed` | ✕「容器失敗」 | 列出失敗容器的 `name` |
| `docker-unreadable` | !「讀不到 Docker」 | 原因，加「這不等於容器正常」 |
| `round-failed` | ↻「第 N 輪失敗」 | `skill` 與「取自動作紀錄」 |

**不顯示「記憶體不夠」與結束碼**（requirements「畫面」節）。

每一個畫面上的欄位從哪來（4.4）：

| 畫面上的欄位 | 它在畫面那一側從哪拿 | 已有嗎 |
|---|---|---|
| 標題副標題的狀況種類 | `gateAlerts` 的回傳 | 新增，G1 |
| 失敗容器的名稱 | `GateAlert.container-failed.names`，來自 `ContainerView.name` | `ContainerView.name` 已有，其餘新增 |
| 讀不到的原因 | `GateAlert.docker-unreadable.reason`，來自 `ContainersResult.reason` 或 `ContainersState.stale` | 已有 |
| 第 N 輪的 N 與站 | `GateAlert.round-failed`，來自 `StationTrace.rounds.length` 與 `StationView.skill` | 已有 |
| 容器卡的所有欄位 | `ContainerCard` 已畫：`name`、`station`、`skill`、`state`、`elapsed_s`、`log` | 已有 |
| 「只顯示最後 200 行，共 N 行」 | 既有 `LogView`，用 `log.total`、`log.total_exceeds` | 已有 |
| 連結目標 | 詳細頁路徑加「容器」那一塊的錨點。路徑由 #169 擁有；沿用詳細頁現有的 `data-block="container"` | 錨點已有，路徑待 #169 |

所有欄位都已有。**這一塊不需要新的 server 欄位，也不打新的 API。**

規則：

| 項目 | 做法 |
|---|---|
| 輪詢 | 直接用 `useContainers`：有跑中的容器 3 秒，否則 10 秒（R3 第 9 條）。不重寫輪詢 |
| 決定頁與詳細頁同時開 | 各自呼叫自己的 `useContainers`。同一時間只會開一頁 |
| 按鈕 | 沒有（R3 第 2 條）。連結是 `<a>`，不是啟停動作 |
| 決定按鈕不被推開 | 這一塊在「你的決定」**下面**，log 區固定高度（`LogView` 已做）。決定按鈕的位置由右欄的排法保證（R2 第 2 條），見 G4 |
| 亮暗模式 | 用 Mantine 主題色，不寫死色碼（R4 第 4 條） |
| 讀容器失敗 | 這一塊自己顯示「讀不到 Docker」。**不丟例外往外**，決定頁其他塊照畫（R4 第 5 條）。**不寫「沒有容器在跑」**（R4 第 6 條） |
| 沒有 GitHub 憑證 | 照樣顯示，容器那一條路不依賴 `reader` |

### G3 初始資料 — Summary Only

要補的情況，對到 Requirement 6：

| # | 情況 | 對到 |
|---|---|---|
| 1 | 一筆關卡上的任務：Docker 回報一個失敗的容器，帶 log | R6 第 2 條 |
| 2 | 一筆關卡上的任務：`unreadable`（讀不到 Docker） | R6 第 2 條 |
| 3 | 一筆關卡上的任務：現在的站最後一輪是 `failure`，Docker 上沒有容器 | R6 第 2 條，R3 第 11 條 |
| 4 | 一筆關卡上的任務：三種同時成立 | R6 第 3 條 |
| 5 | 一筆關卡上的任務：三種都不成立 | R6 第 4 條 |
| 6 | 容器 log 超過 200 行、很長的一行、還沒有輸出、讀不到 log 各一個 | R6 第 5 條 |

`seed/containers.json` 已經有一部分情況（`console-container` 的 C5）。優先重用已有的，只補缺的。要掛到「在關卡上」的任務，那些任務的動作紀錄在 `seed/traces/` 已有幾個；`failure` 的最後一輪沒有的話才新增。

`scripts/seed-verify.mjs` 多檢查：上面第 1 到 5 種各至少一筆。

`.factory/contract.json` 的 `allowance`：「跑了多久」與 log 時間欄由 `console-container` 已登記。這一塊沿用，**確認還在**，不重複加。

### G4 掛上決定頁右欄 — Summary Only

依賴 #172。在決定頁的右欄「你的決定」下面放 `<GateContainerAlert task={task} />`。四種決定頁（規格、審查、驗證、分辨站提問）都放（R2 第 3 條）。

產線圖不動（R2 第 5 條）。

#172 還沒有決定頁時，這一塊**不開工**。G1、G2、G3 先合併不受影響，它們沒有人呼叫、沒有畫面。

---

## 7. Data Models

**沒有新的資料模型。** `ContainersResult`、`ContainerView`、`ContainerLog`、`TraceRound`、`StationView` 都已有。

只新增前端用的 `GateAlert`（G1）：三種的聯集，只在 `src/shared/gate-alert.ts` 與畫面用，不進任何 API 回應、不存。

---

## 8. System Flows

```mermaid
sequenceDiagram
  participant B as 決定頁
  participant H as useContainers
  participant S as 既有路由
  B->>H: 任務編號
  H->>S: GET 容器
  S-->>H: ContainersResult 或失敗
  H-->>B: ContainersState
  B->>B: gateAlerts 判斷
  B->>B: 空就不畫，不空就畫框
  H->>S: 3 秒或 10 秒後再問
```

| 步驟 | 說明 |
|---|---|
| 判 | 每次渲染重算。`Task` 更新（動作紀錄多一輪）或容器狀態變了，狀況跟著變。不另外存，所以刷新後與 GitHub、repo 一致（R5 第 4 條） |
| 再問 | 照 `useContainers`。決定頁離開就清掉計時器 |

---

## 9. Testing Strategy

| 層 | 驗什麼 |
|---|---|
| G1 單元 | 三種各自成立；三種同時成立回三個；都不成立回 `[]`；`loading` 只判第三種；`stale` 當讀不到；`status: "ok"` 而容器空；容器全是跑中；多個失敗容器；別站的 `failure` 不算（只有非現在的站失敗）；沒有 `current` 站；`trace` 是 `null`；`rounds` 是空；最後一輪是 `success`、`other`；前一輪 `failure` 而最後一輪 `success`；`round` 的 N 等於 `rounds.length` |
| G2 元件 | 無狀況時回 `null`，容器裡沒有任何節點；三種各自的文字、圖示；同時成立三條都在；只有第三種而且沒有容器時：寫「容器已經不在，跑完的容器不留 log」，沒有 log 區；有容器時畫 `ContainerCard`；log 超過 200 行、空、讀不到的標示（沿用 `ContainerCard` 的測試，這裡確認有帶進來）；`<script>` 以文字出現；沒有 `button` 元素；有連結；來源說明在；`loading` 時不寫「沒有容器」；讀容器失敗不丟例外 |
| G3 | `npm run seed:verify` 涵蓋上表第 1 到 5 種 |
| 全部 | `npm test`、`npm run build`、`npm run check:secrets` |
| 證據 | 驗證站錄影：開三種各一筆、開三種同時一筆、開都沒有的一筆；切暗色模式；log 往上捲不被拉回；決定按鈕在出現與消失之間不動位置。**要真瀏覽器才看得到的那幾項由驗證站錄，不是實作站的完成狀態** |

SPEC.md 不變量：

| 不變量 | 這一筆 |
|---|---|
| 1、2、11 | 沒有動綁定、標頭、路由 |
| 3、5、10 | 沒有新按鈕 |
| 4 | 狀況每次重算，不存。容器那一塊來自 Docker，照 `console-container` 已定 |
| 6、7、8、9 | 沒有動到 |

---

## 10. Integration & Migration Notes

每一塊合併後 CI 的樣子：

| 合併到 | CI | 理由 |
|---|---|---|
| G1 | 綠 | 只新增純函式與測試，沒有人呼叫 |
| G2 | 綠 | 只新增元件與測試，沒有頁面掛它。**驗證：沒有可操作的畫面**，證據指向測試 |
| G3 | 綠 | 只改 `seed/` 與 `seed:verify`。G2 的測試自己組資料，不靠 `seed/`。**驗證：沒有可操作的畫面** |
| G4 | 綠 | 加一行。這時預覽才有畫面可錄，而 G3 的資料已先在 |

G3 排在 G4 前面：畫面那一塊的驗證站要有資料才錄得到三種狀況，不然只錄到空狀態（腳手架 #77）。G4 `--blocked-by` G1、G2、G3，**還要 blocked-by #172 本身**：#172 關掉時決定頁一定做完了。

沒有資料遷移。沒有新依賴。

和 `console-container` 的關係：這一筆**用**它的 `useContainers`、`ContainerCard`、`LogView`、路由，不改它們。它們改了簽名，G2 的測試會紅，這是我們要的。

和 `task-detail-layout`（#174）的關係：#174 重排詳細頁，可能動到 `ContainerSlot` 與詳細頁的錨點。G2 的連結指向「容器」那一塊，沿用 `data-block="container"`。#174 改了它，要連動；列在第 11 節第 3 題。

---

## 11. Open Questions / Risks

| # | 題 | 設計暫定 | 影響 |
|---|---|---|---|
| 1 | 「第 N 輪」的 N | `rounds.length`，也就是這一站目前已跑的輪數，最後一輪即第 N 輪 | 若動作紀錄不完整（缺輪），N 會偏小。顯示的是動作紀錄的事實，不是推測 |
| 2 | 失敗的容器只在 Docker 上留一小段時間（`--rm`） | 照讀。看得到就顯示，看不到就用第 3 種那一句話 | 廠主晚一步打開決定頁，只看得到「第 N 輪失敗」，沒有 log。這是 requirements「要廠主回答」第 2 題建議（a）的代價 |
| 3 | 連到詳細頁「容器」那一塊的路徑 | 路徑由 #169 擁有，錨點用既有的 `data-block="container"`。#174 可能改排版 | 路徑或錨點改了連結會失效。G4 開工時以當時的實作為準；找不到就回報，不猜 |
| 4 | 決定頁的檔案與右欄結構 | #172 擁有。G4 到時再看 | #172 沒做完，G4 不開工 |
| 5 | 決定按鈕不被推開 | 由右欄排法保證：「你的決定」在最上面，這一塊在它下面，log 區固定高度 | 排法在 #172。要真瀏覽器才看得到，由驗證站錄 |
| 6 | 同時開決定頁與詳細頁會各輪詢一次 | 接受 | 兩頁不同時開，所以不會真的疊 |

### 要廠主回答

| | 還沒決定的事 | 這一版寫成什麼 | 廠主要做什麼 |
|---|---|---|---|
無。requirements 那三題已核准（採建議）。**這一道沒有要工廠共用層改動的東西。**

---

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1 第 1、2、3 條 | G1（判斷）、G2（寫出） |
| R1 第 4 條 | G1（回多個）、G2（逐條畫） |
| R1 第 5 條 | G1（回 `[]`）、G2（回 `null`） |
| R1 第 6、7 條 | G1（只看 `current` 站、沒有輪不成立） |
| R2 第 1 條 | G4 |
| R2 第 2 條 | G2（log 區固定高度）、G4（排法） |
| R2 第 3 條 | G4 |
| R2 第 4 條 | G2 |
| R2 第 5 條 | G4（不動產線圖） |
| R3 第 1、4 到 10 條 | G2（直接用 `ContainerCard` 與 `LogView`） |
| R3 第 2、3 條 | G2 |
| R3 第 11 條 | G2 |
| R4 第 1、2、3、4 條 | G2 |
| R4 第 5、6 條 | G2 |
| R5 第 1、2、3 條 | G2（只用既有路由與既有 `useContainers`，沒有新 server 程式） |
| R5 第 4、5 條 | G1、G2（不存、不送事件、log 純文字） |
| R5 第 6、7、8 條 | G1 到 G4 各自的測試與建置 |
| R6 第 1 條 | 沿用既有的 seed 路由，不新增 |
| R6 第 2、3、4、5 條 | G3 |
| R6 第 6 條 | G3（確認 `allowance` 仍在） |

反過來看：G1（R1、R5 第 4 條）、G2（R1 第 1 至 5 條、R2 第 1、2、4 條、R3、R4、R5）、G3（R6）、G4（R2 第 1、3、5 條）。沒有塊對不到條件。
