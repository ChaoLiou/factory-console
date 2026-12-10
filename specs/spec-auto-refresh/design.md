# 技術設計 — spec-auto-refresh

## 1. Overview

`useSpec` 的 effect 只依賴任務編號，所以規格只在打開那一刻讀一次。改成：它跟著首頁輪詢的成功時間戳重讀（做法與 `useRelationsFollowPoll` 相同），而且重讀不回到 `loading`、失敗不覆蓋舊的、舊回應不蓋新的。預覽的規格讀取也要跟著輪詢的 step 變，初始資料才造得出「規格在打開之後才變」。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 決定頁的規格跟著每次任務重讀成功而重讀 | 規格書頁、手機版規格頁（requirements 範圍不包含） |
| 重讀不閃、不洗輸入框、不被舊回應蓋掉 | 改輪詢間隔 |
| seed 預覽造得出規格中途推進 | 新增失敗提示版面 |

## 3. Boundary Commitments

| # | Boundary | 一句話 |
|---|---|---|
| 1 | 預覽規格跟著 step | seed 模式的 `/api/specs*` 套用同一份 seed-script，初始資料有一筆規格關卡任務在重讀後推進一道 |
| 2 | 前端規格重讀 | `usePoll` 多回一個 `seedQuery`，`useSpec` 跟著它重讀，`DecideRoute` 把它傳進去 |

塊 2 不依賴塊 1 才能合併；塊 1 先做，塊 2 的證據才錄得到。

## 4. Architecture

```mermaid
flowchart LR
  A[usePoll 成功] --> B[App 取 lastOk 與 seedQuery]
  B --> C[DecideRoute]
  C --> D[useSpec 重讀]
  D --> E["GET /api/specs/:feature"]
  E --> F[seed 模式套 step 的 closeSpecGates]
```

| 節點 | 說明 |
|---|---|
| A→B | 已有，`poll.lastOk` 就是成功時間戳 |
| D→E | 只打已知功能名，不再每次先打列表 |
| F | 只有 source 是 seed 才走；GitHub 模式不看任何模擬參數 |

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/server/routes/read.ts` | 改：`/api/specs`、`/api/specs/:feature` 在 seed 模式套 seed-script | 1 |
| `src/server/routes/poll.ts` | 改：抽出「依 step 得到讀取來源」給兩處共用 | 1 |
| `seed/` 的 issues 與 specs 與 `seed/poll/*.json` | 改：新增一筆規格關卡任務與其 spec.json，加一份在第 1 步把它推進一道的 seed-script | 1 |
| `.factory/contract.json` | 改：`preview.scenarios` 登記該 seed-script（任務內文要寫明） | 1 |
| `src/web/poll/usePoll.ts` | 改：`PollView` 加 `seedQuery` | 2 |
| `src/web/detail/useSpec.ts` | 改：重讀邏輯 | 2 |
| `src/web/App.tsx` | 改：`DecideRoute` 收 `pollAt`、`seedQuery` 並傳給 `useSpec` | 2 |
| 對應的 `*.test.ts(x)` | 新增或改 | 1、2 |

## 6. Components & Interfaces

### 6.1 預覽規格跟著 step — Full Block

| 項目 | 內容 |
|---|---|
| 介面 | `GET /api/specs`、`GET /api/specs/:feature` 多吃 `step`、`seed-script` 兩個查詢參數 |
| 規則 | 只有 `source === "seed"` 且有 `seedDir` 才讀參數；用 `resolveSeedScript` 解；不合法或沒帶就等於原本的 reader |
| 套用 | `closeSpecGates(applyChange(reader, change), gatesToClose(change))`，與 `/api/poll` 同一個函式，不複製邏輯 |
| `fail` | 該 step 是 `fail` 時，規格讀取也回 502 與同一句 `SIM_FAIL`，這樣重讀失敗也錄得到 |
| 邊界 | GitHub 模式帶了這兩個參數：忽略，結果與沒帶相同 |
| 初始資料 | 新增一筆任務在規格關卡（可從首頁點進決定頁），其 `spec.json` 有 `issue` 指到它，requirements 已核准、design 未核准；seed-script 第 1 步讓 `close_spec_gates` 對它為真，design 變成已核准 |

### 6.2 前端規格重讀 — Full Block

欄位來源（4.4）：

| 畫面欄位 | 從哪來 |
|---|---|
| 規格全文 | 既有 `SpecFeature`（`/api/specs/:feature`） |
| 核准進度 | 既有 `SpecFeature` 的 spec.json 核准欄位 |
| 「讀不到規格：<原因>」 | 既有 `SpecState` 的 `failed.reason` |
| 重讀觸發 | 既有 `poll.lastOk`（`PollStamp \| null`） |
| seed 重讀參數 | **新增** `PollView.seedQuery: string`（上一次成功那次請求用的 `step=…&seed-script=…`，GitHub 模式與沒讀過時是空字串） |

`useSpec(task, stamp, seedQuery)`：

| 規則 | 內容 |
|---|---|
| 依賴 | effect 依 `wanted` 與 `stamp`；`stamp` 是 `null`（還沒輪詢過）時只讀打開那一次 |
| 換任務 | `wanted` 變了：狀態回 `loading` 並丟掉舊的（對 1.4） |
| 重讀 | `wanted` 沒變、`stamp` 變了：不動狀態直到結果回來（對 2.1） |
| 失敗 | 已有 `loaded`：保留；沒有：`failed`（對 2.2、2.3） |
| 功能名 | 第一次從 `/api/specs` 找出名稱後記在 ref；重讀只打 `/api/specs/<名>`；回 404 才清掉並重走列表一次 |
| 舊回應 | 每次請求有遞增序號，序號不是最新的丟掉；cleanup 時 `alive=false`（對 2.5、1.3） |
| 結果相同 | 內容與核准進度深度相等時不換物件，輸入框所在的元件不重掛（對 2.4） |
| 唯讀 | 只有 GET（對 1.6） |

輸入框不在 `useSpec` 裡：它由 `DecidePage` 的本地狀態持有，只要 `spec` 的 `phase` 不經過 `loading`，元件樹不變，字與焦點就留著。

## 7. Data Models

沒有新的持久資料。`PollView` 加一個字串欄位；`SpecState` 不變。

## 8. System Flows

| 步驟 | 動作 |
|---|---|
| 1 | 任務重讀成功，`poll.lastOk` 換了 |
| 2 | `useSpec` 的 effect 重跑，發一次 GET |
| 3 | 回來：序號最新且內容有差，換掉狀態；沒差，不動 |
| 4 | 回來失敗：已讀過就不動；沒讀過就 `failed` |

**頻率與成本（4.6）：**

| | 數字 |
|---|---|
| 多久被叫一次 | 每次任務重讀成功一次，預設 30 秒；只在決定頁開著且任務在規格關卡時 |
| 一次做多少事 | 1 個請求：`/api/specs/<名>`，server 讀該功能 4 個檔（spec.json 與三份 md）；目前每次打開才有的列表請求在重讀時省掉 |
| 乘起來 | 約每秒 0.03 個請求。GitHub 模式下是每 30 秒讀 4 個檔，比每秒一次小兩個數量級 |

時鐘與資料時間分開：觸發只吃 `poll.lastOk`（資料進來的時間），不吃每秒走的 `clockNow`。

## 9. Testing Strategy

| 測什麼 | 怎麼測 |
|---|---|
| 1.1、1.2 | hook 測試：`stamp` 換了，fetch 被呼叫，狀態換成新的 feature |
| 1.3、1.5 | 卸載或任務離開規格關卡後 `stamp` 再換，fetch 次數不增加 |
| 1.4 | `wanted` 換了：狀態回 `loading` 後讀新的 |
| 1.6 | 所有請求的 method 都是 GET |
| 2.1 | 重讀進行中，狀態一直是 `loaded` |
| 2.2、2.3 | 先成功再失敗：保留；第一次就失敗：`failed` |
| 2.4 | 元件測試：重讀成功前後輸入框的值與 `document.activeElement` 不變 |
| 2.5 | 兩個請求，後送的先回、先送的後回：最後是後送的結果 |
| 3.1、3.2 | server 測試：帶 `step=1` 與該 seed-script，`/api/specs/<名>` 的核准進度比 `step` 未帶時多一道；首頁任務列表含這一筆且在規格關卡 |
| seed 與 GitHub 分界 | GitHub 模式帶參數，結果與沒帶相同 |
| **請求預算** | 在假時鐘下跑 10 次輪詢成功，數 fetch：`/api/specs`（列表）至多 1 次、`/api/specs/<名>` 至多 11 次；超過就紅。放在 `checks.json` 的 `commands.test` 跑得到的測試檔 |

## 10. Integration & Migration Notes

| 順序 | 內容 |
|---|---|
| 1 | 塊 1：server 與初始資料與 `contract.json` |
| 2 | 塊 2：前端。依賴塊 1 的初始資料才錄得到畫面 |

沒有資料遷移。`seedQuery` 在 GitHub 模式是空字串，行為不變。

## 11. Open Questions / Risks

| 項目 | 說明 |
|---|---|
| 規格全文很大時 | 每 30 秒重讀一次的流量；用「內容相同不換物件」擋住重繪，請求本身擋不掉 |
| GitHub 額度 | 每 30 秒多讀 4 個檔。輪詢本身已有額度顯示；若額度吃緊要另開任務 |
| 使用者正在退回／核准時重讀 | 只換顯示的資料，不碰動作按鈕的送出狀態；退回與核准之後既有的整頁重新整理照舊 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| R1.1、1.2 | 6.2 重讀、依賴 |
| R1.3 | 6.2 舊回應（cleanup） |
| R1.4 | 6.2 換任務 |
| R1.5 | 6.2 依賴（`wanted` 為 null） |
| R1.6 | 6.2 唯讀 |
| R2.1 | 6.2 重讀 |
| R2.2、2.3 | 6.2 失敗 |
| R2.4 | 6.2 結果相同與輸入框說明 |
| R2.5 | 6.2 舊回應 |
| R3.1、3.2 | 6.1 |
