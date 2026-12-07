# 設計文件 — task-detail-layout

來源任務：#174。需求見 `requirements.md`，畫面方案見 `ui/task-detail.html`。

## 1. Overview

詳細頁現在是 `DetailPage.tsx` 由上到下疊九個區塊。這一筆把它改成兩欄：主欄放現在、走過的路、各站做過的事、PR、內文、容器；側欄放這筆任務、關係、工廠底層。頂端加一排頁內跳轉。

不新增 API、不新增 server 端欄位、不新增模型。新畫面用的資料，`Task`、`StationView`、`StationTrace`、`LabelEvent` 裡已經有。現有區塊的元件（`Now`、`FactoryPanel`、`Walked`、`PullCard`、`ContainerSlot`、關係那幾個）**不改內容，只換位置**。

新增三樣東西：「這筆任務」摘要、標籤事件時間線、內文區。改一樣：動作紀錄改成一輪一列的表。

## 2. Goals / Non-Goals

**Goals**

- 重排之後，現在這版的每一項資訊都在（Requirement 1）。
- 兩欄、頁內跳轉、動作紀錄成表、摘要、時間線、內文（Requirement 2、3）。
- 預覽的初始資料涵蓋極端的量（Requirement 5）。

**Non-Goals**

- 不加等級、「去做決定 →」、頁間導覽、已結束容器、名詞卡、時間線敘述、手機版。理由見 `requirements.md` 的範圍不包含。
- 不動「現在」的按鈕，不新增會改任務的按鈕。
- 不把費用加進「這筆任務」的合計。Requirement 2 第 3 條只要輪數、token、時間。費用留在各站動作紀錄原本的位置。
- 不改 server、不改 `src/shared/model.ts`。

## 3. Boundary Commitments

| 塊 | 做什麼 | 依賴 |
|---|---|---|
| D1 初始資料 | `seed/` 補上極端的量，`scripts/seed-verify.mjs` 檢查它們在 | 無 |
| D2 摘要與時間線的推導 | 純函式：各站動作紀錄合計、標籤事件時間線、內文行數。沒有畫面 | 無 |
| D3 動作紀錄表 | `TraceCard` 的輪次清單改成一輪一列的表 | D1 |
| D4 版面骨架與跳轉 | `DetailPage` 分兩欄、頂端跳轉、窄的時候側欄接後面、搬位 | D3 |
| D5 新區塊 | 「這筆任務」卡、時間線、內文區，掛進 D4 的兩欄 | D2、D4 |

排序理由：D1 先，因為 D3 起每一塊都有畫面要錄，錄之前要有資料。D2 沒有畫面。D3 只動一個既有元件，先合併，D4 搬位時它已經是新的樣子。

## 4. Architecture

```mermaid
flowchart LR
  Page[DetailPage] --> Jump[JumpBar]
  Page --> Main[主欄]
  Page --> Side[側欄]
  Main --> Now
  Main --> Walked
  Main --> Timeline
  Main --> Stations[StationTabs]
  Main --> Pull[PullCard]
  Main --> Body[TaskBody]
  Main --> Container[ContainerSlot]
  Side --> Summary[TaskSummary]
  Side --> Relations
  Side --> Factory[FactoryPanel]
  Stations --> Trace[TraceCard 表]
  Summary --> Derive[summary.ts]
  Timeline --> Derive
  Body --> Derive
```

| 形狀 | 意思 |
|---|---|
| 箭頭 | 「畫它」或「用它算」 |
| `summary.ts` | 純函式，不碰 React，不碰網路 |

資料流向沒變：`App` 已經把 `tasks` 與 `relation` 交給 `DetailPage`，新區塊都從 `task` 算出來。

**頁內跳轉不能用 `<a href="#...">`。** 路由放在 hash 裡（`src/web/route.ts`），hash 一變，`parseRoute` 會把頁換成首頁。所以跳轉是 `type="button"`，點了呼叫 `scrollIntoView`，不動 hash。每個主欄區塊加一個 `id`，前綴 `detail-`，不跟首頁的錨點（`Shell.tsx` 的 `ANCHORS`）撞名。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `seed/issues.json` | 改：新增任務 | D1 |
| `scripts/seed-verify.mjs` | 改：加檢查 | D1 |
| `src/web/detail/summary.ts` | 新增 | D2 |
| `src/web/detail/summary.test.ts` | 新增 | D2 |
| `src/web/line/TraceCard.tsx` | 改：輪次清單成表 | D3 |
| `src/web/line/TraceCard.test.tsx` | 改 | D3 |
| `src/web/detail/DetailPage.tsx` | 改：兩欄、搬位 | D4 |
| `src/web/detail/JumpBar.tsx` | 新增 | D4 |
| `src/web/styles.css` | 改：兩欄、窄時的規則、表、收合 | D3、D4、D5 |
| `src/web/detail/detail.test.tsx` | 改：區塊位置 | D4 |
| `src/web/detail/TaskSummary.tsx` | 新增 | D5 |
| `src/web/detail/Timeline.tsx` | 新增 | D5 |
| `src/web/detail/TaskBody.tsx` | 新增 | D5 |

測試檔照 `docs/tech-spec.md`：放被測檔旁邊。

## 6. Components & Interfaces

### D1 初始資料 — Full Block

現有初始資料已涵蓋的，不重做。實作時先對照，缺的才補。

| Requirement 5 第 2 條要的 | 現有的 | 要補 |
|---|---|---|
| 沒有 PR 的任務 | `seed/issues.json` 大部分任務沒有對應的 PR | 無 |
| 很多輪動作紀錄 | `seed/traces/t112-implement-many-rounds.json` | 無 |
| 有偏高標記的一輪 | `t102`、`t125`、`t126` | 無 |
| 已關掉的任務 | #113、#117 | 無 |
| 有很多子任務 | #116 只有 2 筆 | **補：** 一筆父任務與 30 筆已關掉的子任務 |
| 內文很長 | 現有內文都是一句 | **補：** 一筆內文 60 行，其中一行是沒有空白的長字串，標題也很長 |

邊界條件：

- 現有的 `Children` 只畫 `tasks` 裡找得到的編號（`src/web/relations/Children.tsx`），所以 30 筆子任務要真的是 30 筆任務，不能只在 `sub_issues` 列 30 個編號。
- 子任務標題與全部新增的標題都以「範例：」開頭。`seed-verify.mjs` 最後一段會查。
- 子任務設成已關掉：關掉的任務沒有位置，不會擠進首頁的框，也不會動到 `seed-verify.mjs` 對首頁各框的檢查。
- 新增的內文不含 `/home/`、不含像憑證的字串。`seed-verify.mjs` 會查。
- `seed-verify.mjs` 新增兩條檢查：有任務的 `sub_issues` 至少 30 個而且都在 `issues` 裡；有任務的內文超過 8 行。

### D2 摘要與時間線的推導 — Full Block

介面（`src/web/detail/summary.ts`）：

| 函式 | 輸入 | 輸出 |
|---|---|---|
| `traceTotals(stations)` | `StationView[]` | `{ rounds: number; tokens: number \| null; tokens_missing: number; duration_ms: number \| null; duration_missing: number } \| null` |
| `labelTimeline(stations)` | `StationView[]` | `TimelineRow[]`，`TimelineRow = { at; station; actor; action; label }` |
| `bodyLineCount(body)` | `string` | `number` |

規則：

| 函式 | 規則 |
|---|---|
| `traceTotals` | 只看 `trace` 不是 null 的站。全部都是 null 就回 `null`，畫面寫「沒有動作紀錄」。`rounds` 是各站 `summary.rounds` 加總。`tokens` 加各站 `summary.tokens`，**null 的那一站不加**；全部都是 null 就回 `null`，不是 0。`*_missing` 是各站 `summary.tokens_missing`、`summary.duration_missing` 加總。時間同理 |
| `labelTimeline` | 把每一站的 `label_events` 攤平，每一列帶它所屬的 `station`。`at` 由舊到新；`at` 一樣的保持原順序（先照站的順序，再照站內的順序）。一筆都沒有回空陣列 |
| `bodyLineCount` | 以 `\n` 切開算行數。空字串是 0 |

畫面要的欄位從哪來：

| 欄位 | 來源 |
|---|---|
| 輪數合計 | `StationTrace.summary.rounds`（既有） |
| token 合計與缺幾輪 | `TraceSummary.tokens`、`tokens_missing`（既有） |
| 時間合計與缺幾輪 | `TraceSummary.duration_ms`、`duration_missing`（既有） |
| 時間線每一列 | `LabelEvent.at`、`actor`、`action`、`label`（既有），站名是 `StationView.station`（既有） |
| 內文 | `Task.body`（既有） |

**全部既有，不需要改 server 或 `model.ts`。**

### D3 動作紀錄表 — Full Block

`TraceCard` 現在每一輪是一個可展開的 `UnstyledButton` 加一長串 `Group`。改成 `<table>`，一輪一列。展開看工具呼叫保留，因為 Requirement 1 第 1 條「動作紀錄」要全部在。

| 欄 | 來源（既有） |
|---|---|
| 輪 | 列在 `StationTrace.rounds` 裡的順序，從 1 起算 |
| 開始時間 | `TraceRound.started_at` 經 `formatTime` |
| 結果 | `TraceRound.result`，圖示加字，沿用 `RESULT` 對照表 |
| 模型 | `TraceRound.model`，null 寫「沒有」 |
| 對話輪數 | `TraceRound.turns`，null 寫「沒有」 |
| token | `TraceRound.tokens`；偏高標在格子旁，來自 `tokens_high` |
| 跑了多久 | `TraceRound.duration_ms`；偏高標在格子旁，來自 `duration_high` |
| 費用 | `TraceRound.cost` |
| 被擋 | `TraceRound.blocked`，大於 0 才標 |
| 工具呼叫數 | `TraceRound.tools.length`，0 就寫 0，因為這一欄是計數，不是缺值 |

邊界條件：

- 「偏高」是 `High` 元件，放在 token 或時間那一格裡，不進結果欄（Requirement 2 第 6 條）。
- 每一列的展開鈕是列首的 `button`，`aria-expanded` 與 `aria-controls` 照現在。展開區是這一輪的工具呼叫，內容與 `ToolRow` 不變。
- 保留現有的 `data-part`、`data-col`、`data-flag` 屬性。它們是現有測試與證據在找的。
- 一站零輪時 `trace` 是 null，沿用「沒有動作紀錄」。
- 12 輪的站：表本身限高並可捲動，不撐長整頁（Requirement 2 第 9 條）。
- 摘要六格、`Rules`、`repeated_failure` 警示照舊，不動。

### D4 版面骨架與跳轉 — Summary Only

`DetailPage` 改成頂端（回產線、標題、標籤、跳轉）加一個兩欄的容器。窄的時候用 CSS 讓側欄接在主欄後面，不寫 JavaScript 去量寬度。跳轉是 `JumpBar`，一排 `type="button"`，點了 `scrollIntoView` 到對應的 `id`；沒有 `id` 對上的就不畫那一顆。現有各區塊的 `data-block` 屬性保留。找不到任務時照現在：回產線加「找不到 #編號」，不畫兩欄。

### D5 新區塊 — Full Block

涉及的區塊都是新的畫面，而且有「缺值」「空的」兩種邊界，所以寫完整。

**TaskSummary（側欄「這筆任務」）**

| 欄位 | 來源 | 空或缺時 |
|---|---|---|
| 所在的站與狀態 | `Task.place`（`box`、`state`），文字照 `STATE_TEXT`（既有，`Now.tsx`） | `place` 是 null 寫「已關掉」 |
| 類型 | `Task.kind_labels`（既有） | 空就寫「沒有」 |
| 輪數、token、時間合計 | `traceTotals`（D2） | 回 `null` 時整塊只寫「沒有動作紀錄」 |
| 缺幾輪 | `traceTotals` 的 `tokens_missing`、`duration_missing` | 0 就不寫；大於 0 寫「不含缺的 N 輪」，沿用 `TraceCard` 的 `Missing` 寫法 |

合計裡 token 回 `null`（每一站的 token 都缺）時寫「沒有」，不寫 0。

**Timeline（主欄「走過的路」下面）**

| 欄位 | 來源 | 空或缺時 |
|---|---|---|
| 每一列：時間、站、誰、貼上或撕掉、標籤 | `labelTimeline`（D2） | 沒有任何一列時寫「沒有標籤事件」 |

「貼上」「撕掉」的字照 `StationPanel` 現有的寫法。時間用 `formatTime`。列很多時限高並可捲動。

**TaskBody（主欄「內文」）**

| 欄位 | 來源 | 空或缺時 |
|---|---|---|
| 內文 | `Task.body`，用現有 `Text` 元件畫（留言也是用它畫的），純文字 | 空字串寫「這筆任務沒有內文」 |

- `bodyLineCount` 大於 8 預設收合，用展開與收起的 `button`，`aria-expanded` 照現有慣例。8 行以內不畫這顆。
- 收合是 CSS 限高，不是截斷字串，所以展開前後文字內容一樣。
- 長字串用 `overflow-wrap: anywhere`，不撐寬。標題同理。

## 7. Data Models

不新增，不改。`TimelineRow` 與 `traceTotals` 的回傳型別只在 `summary.ts` 裡，前端內部用，不進 `src/shared/model.ts`。

## 8. System Flows

```mermaid
sequenceDiagram
  participant B as 瀏覽器
  participant P as DetailPage
  participant D as summary.ts
  B->>P: 開 #/task/N
  P->>P: 在 tasks 找 N
  P->>D: traceTotals, labelTimeline
  D-->>P: 合計與時間線
  P-->>B: 兩欄
  B->>P: 點跳轉
  P->>B: scrollIntoView
```

| 步驟 | 說明 |
|---|---|
| 找 N | 找不到就畫「找不到 #N」，不往下 |
| 合計與時間線 | 每次畫都重算，不存 |
| 跳轉 | 不碰 hash，所以路由不變 |

## 9. Testing Strategy

| 塊 | 怎麼驗 |
|---|---|
| D1 | `npm run seed:verify` 綠，而且新增兩條檢查在初始資料少了那一筆時會紅 |
| D2 | `summary.test.ts`：沒有任何動作紀錄回 `null`；有一站 token 缺，合計不含它而且 `tokens_missing` 正確；全缺回 `null` 不是 0；時間線由舊到新、同時間保持順序、沒有事件回空；`bodyLineCount` 的 0、1、8、9 行 |
| D3 | `TraceCard.test.tsx`：一輪一列；偏高標在 token 或時間那一格、不在結果欄；缺值寫「沒有」；工具呼叫數 0 寫 0；展開還看得到工具 |
| D4 | `detail.test.tsx`：主欄與側欄各自有哪些區塊；跳轉是 `button` 而且點了之後 `window.location.hash` 沒變；找不到任務沒有兩欄 |
| D5 | 對照 Requirement 2 第 3、4、11、12、13 條、Requirement 3：空的、缺的、9 行內文、60 行內文、很長的字 |
| 全部 | `npm test`、`npm run build`、`npm run check:secrets`、`npm run seed:verify` |

數量從 `seed/` 讀，不寫死（`docs/tech-spec.md` 的測試慣例）。

**只有真瀏覽器看得到的**，是驗證站的證據：兩欄並排與窄的時候接在後面；點跳轉真的捲到那一區；偏高標在格子旁的樣子。寫成證據項目，不寫成實作站的完成狀態。

## 10. Integration & Migration Notes

| 順序 | 塊 | 合併後的狀態 |
|---|---|---|
| 1 | D1 | 只多初始資料與檢查，畫面不變 |
| 2 | D2 | 多一個沒人用的模組，畫面不變 |
| 3 | D3 | 動作紀錄成表，其他不變 |
| 4 | D4 | 兩欄與跳轉，內容照舊 |
| 5 | D5 | 側欄多摘要，主欄多時間線與內文 |

每一塊合併之後，`red_blocks_merge` 的檢查都過得了。D2 的新模組沒有被引用，不會讓型別檢查或建置紅。

不改合約的 `preview.scenarios`：這一筆沒有新增讓預覽造情境的網址參數，情境都在初始資料裡。

## 11. Open Questions / Risks

| # | 事 | 目前的處理 |
|---|---|---|
| 1 | D1 新增 31 筆任務（一筆父任務加 30 筆子任務），會讓首頁以外讀 `issues.json` 的測試遇到比較多筆 | 子任務是已關掉的，不進首頁各框。測試依慣例從 `seed/` 讀數量。實作時若有測試寫死數字，改成從 `seed/` 讀，那是該修的測試 |
| 2 | 現有測試可能假設詳細頁區塊的 DOM 順序（九個區塊由上到下） | D4 改 `detail.test.tsx`，不改別的檔案的測試。改到別的檔案的測試就在 PR 寫明 |
| 3 | `TraceCard` 也在首頁別處被用嗎 | 實作前 `grep TraceCard`。有別的用法，表照樣套用，因為那是同一份資料的同一種呈現 |
| 4 | 合計的「缺幾輪」假設 `tokens_missing` 是缺的輪數 | 讀 `src/server/local/traces.ts` 確認。不是輪數就停下來回報，不要自己換算 |

廠主的四個問題在 requirements 已答（預先核准）。這裡沒有新的要廠主回答的事。

## 12. Requirements Traceability

| 驗收條件 | 對到哪一塊 |
|---|---|
| Requirement 1 第 1、2、3、4 條 | D3（動作紀錄保留全部欄位）、D4（搬位不改內容） |
| Requirement 1 第 5、6、7 條 | D4（找不到、已關掉、異常都沿用既有元件） |
| Requirement 2 第 1、2、7、8 條 | D4 |
| Requirement 2 第 3、11、12 條 | D2、D5 TaskSummary |
| Requirement 2 第 4、13 條 | D2、D5 Timeline |
| Requirement 2 第 5、6 條 | D3 |
| Requirement 2 第 9、10 條 | D3（表限高）、D5（內文收合、長字換行）、D1（有極端的量可看） |
| Requirement 3 第 1、2、3 條 | D5 TaskBody |
| Requirement 4 第 1、2、3、4、5、6、7、8、9 條 | D4（既有元件原樣搬位）。不新增任何會改任務的按鈕 |
| Requirement 4 第 10 條 | D1 至 D5 每一塊（見第 9 節最後一列） |
| Requirement 5 第 1 條 | D4、D5 |
| Requirement 5 第 2、3 條 | D1 |
| Requirement 5 第 4 條 | D1（動作紀錄的「跑了多久」與「等了多久」本來就在容許清單；新增的表沿用同一批欄位，不新增會變的區域） |

| 塊 | 有對到的驗收條件 |
|---|---|
| D1 | Requirement 5 |
| D2 | Requirement 2 第 3、4、11、12、13 條 |
| D3 | Requirement 2 第 5、6、9 條，Requirement 1 |
| D4 | Requirement 2 第 1、2、7、8 條，Requirement 4 |
| D5 | Requirement 2 第 3、4、9、10、11、12、13 條，Requirement 3 |

沒有驗收條件對不到塊，沒有塊對不到驗收條件。
