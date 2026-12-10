# 設計文件 — status-cards-kpi

來源任務：#469。需求見 `requirements.md`（已核准）。畫面草圖見 `ui/cards.html`。

## 1. Overview

把首頁「狀態」那一列從五個小框（標題加副標）改成五張卡：上段是標籤、數字、圖示，下段一次一筆任務，約 4 秒往上滑換下一筆，點下段去那一筆。

**不動 server，不動資料模型，不新增 API。** 五張卡要的欄位，`Task`、`Place`、`StandingRuns` 都已經有。改的是前端的計算、畫面、樣式，與 `CONTEXT.md` 的說明。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 每張卡下段列出每一筆，不只最久的那一筆 | 整張卡可以點（requirements 範圍不包含） |
| 輪播、停下來、減少動態效果 | 改判定條件、站內時間的算法（照 #433） |
| 深色與窄螢幕 | 手機首頁 `#/m` |
| 說明跟著改，只放在 `CONTEXT.md` | 趨勢膠囊、選取色條 |

## 3. Boundary Commitments

| # | Boundary | 一句話 | 合併後 CI |
|---|---|---|---|
| 1 | 初始資料 | `seed/` 補到五張卡各有兩筆以上、有很長的標題、有同時多個異常原因的 | 綠：只加資料，`seed:verify` 與既有測試用「從 seed 讀」的寫法 |
| 2 | 卡資料計算 | `cells.ts` 新增 `computeCards`，回每張卡的全部筆數與排好序的下段清單 | 綠：舊的 `computeCells` 留著，`StatusRow` 還用它 |
| 3 | 卡畫面與輪播 | `StatusRow` 改畫五張卡；輪播、停下來、減少動態效果、點去哪裡、深色、窄螢幕；刪舊的 `computeCells` 與副標樣式 | 綠：同一塊換掉呼叫端並刪舊函式 |
| 4 | 說明 | `CONTEXT.md` 的「區塊說明 › 狀態」與「格」→「卡」 | 綠：說明解析與涵蓋測試仍通過 |

順序：1 → 2 → 3，4 與 3 無依賴但排在最後。畫面要照 #468 的 `docs/design-system.md`；那份寫完才進實作（任務上已掛 blocked-by #468），所以子任務不再另外等它。

## 4. Architecture

```mermaid
flowchart LR
  T[Task 清單] --> C[computeCards]
  R[StandingRuns] --> C
  N[now] --> C
  C --> S[StatusRow]
  S --> K[StatusCard]
  K --> H[useCarousel]
  K --> L[下段連結 hash]
```

| 元件 | 做什麼 |
|---|---|
| `computeCards` | 純函式。不讀時鐘，時間用呼叫的人給的 `now`。回五張卡 |
| `StatusRow` | 讀 `useStationRuns`，呼叫 `computeCards`，畫五張 `StatusCard` |
| `StatusCard` | 一張卡。上段、分隔線、下段 |
| `useCarousel` | 一張卡自己的輪播狀態：目前第幾筆、停不停、減少動態效果 |

輪播的狀態只活在 `StatusCard` 的 React state。換筆不呼叫任何 API，也不寫任何東西。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `seed/` 底下的任務與派工資料 | 補 | 1 |
| `scripts/seed-verify.test.mjs`、`seed-verify` 的涵蓋清單 | 視需要補 | 1 |
| `src/web/standing/cells.ts` | 新增 `computeCards`、`shortSpan`；3 刪掉 `computeCells` 與副標型別 | 2、3 |
| `src/web/standing/cells.test.ts`、`cells.seed.test.ts` | 新增卡的測試；3 刪舊測試 | 2、3 |
| `src/web/standing/StatusRow.tsx` | 改成畫卡 | 3 |
| `src/web/standing/StatusCard.tsx` | 新增 | 3 |
| `src/web/standing/useCarousel.ts` | 新增 | 3 |
| `src/web/standing/standing.test.tsx`、`Home.test.tsx` | 改成新樣子 | 3 |
| `src/web/styles.css` | 換掉 `stat-*` 樣式；只留等寬數字 class、滑動動畫、`prefers-reduced-motion`、窄螢幕容器查詢 | 3 |
| `CONTEXT.md` | 改說明與「格」→「卡」 | 4 |
| `src/server/glossary/statusHelp.test.ts` | 改成新說明的檢查 | 4 |

沒有 server 檔案、沒有 `src/shared/` 檔案、不改 `.factory/contract.json`（沒有新增預覽造情境的方法，情境靠 seed 的資料量）。

## 6. Components & Interfaces

### 6.1 `computeCards` — Full Block

`computeCards(tasks, now, runs)` 回五個 `Card`，順序固定：待決定、重大、進行中、待派工、異常。

**型別（新增，放在 `cells.ts`，前端內部用，不進 `src/shared/`）：**

| 型別 | 欄位 | 說明 |
|---|---|---|
| `Card` | `key`、`label`、`count`、`items`、`failed` | `key` 沿用 `CellKey`；`label` 是標籤字；`count` 是上段大數字；`items` 是下段清單；`failed`（`boolean`）只有進行中卡可能是 `true`，其餘卡永遠 `false`：`runs` 是 `null` 或 `ok` 是 `false` 時 `true`，否則 `false` |
| `CardItem` | `number`、`title`（`string` 或 `null`）、`pill`、`alert`、`href` | 一行的內容 |

**每個欄位從哪來：**

| 畫面上的欄位 | 從哪拿 |
|---|---|
| 標籤 | `computeCards` 內寫死的五個字，與 `CONTEXT.md`「狀態」那一段一致 |
| 大數字 `count` | 待決定：`waitingTasks(tasks).length`；重大：開著且 `severity.level === "major"` 的筆數；進行中：開著且 `place.state === "running"`；待派工：開著且 `place.state === "queued"`；異常：`tasksInBox(tasks, "異常").length`。與現在五格完全相同 |
| 號碼 | `Task.number` |
| 標題 | `Task.title`。不是字串或空的就是 `null` |
| 膠囊（時間） | `Place.since` 與 `now`，由 `shortSpan` 轉 |
| 膠囊（進行中站內時間） | `StandingRuns.runs[].started_at` 與 `Place.since`，算法照現在的 `runningSub`（開始時間不早於 `since` 才算） |
| 警示 | `StandingRuns.typical[station]` 與 `HIGH_FACTOR`（`src/shared/trace-rules.ts`） |
| 膠囊（重大的位置） | `Place.box`，待決定（`Place.state === "waiting"`）寫「決定」 |
| 膠囊（異常原因） | `Task.status_labels.length`、`Task.pulls.length`、`Line.unknown_labels` |
| 排重大在前 | `Task.severity.level` |
| 連結 | 待決定 `#/decide/<編號>`，其餘 `#/task/<編號>` |
| `k/N` | `StatusCard` 的目前索引與 `items.length`，不是 `count` |

**各卡 `items`：**

| 卡 | 收哪些 | 排序（依序比，最後都是編號小的在前） | 膠囊 |
|---|---|---|---|
| 待決定 | `waitingTasks` | `place.since` 早的在前；`since` 是 `null` 或讀不懂的排最後 | `shortSpan(now − since)`；沒有就空字串 |
| 重大 | 開著且 `severity.level === "major"` | `place.state === "waiting"` 的在前，再依 `place.since` 早的在前，沒有時間的排最後 | `place.box`，待決定寫「決定」；`place` 是 `null` 寫「—」 |
| 進行中 | 進行中且有開始時間的（候選條件照 `runningSub`） | 站內時間長的在前 | `shortSpan(站內時間)`；站內時間 ≥ `typical × HIGH_FACTOR` 時 `⚠ <時間>` 且 `alert` 為 `true`；該站沒有 `typical` 不警示 |
| 待派工 | 開著且 `place.state === "queued"` | `place.since` 早的在前，沒有的排最後 | 同待決定 |
| 異常 | `tasksInBox(tasks, "異常")` | 重大的在前 | 原因照「多狀態、多PR、例外」的順序，用「、」接 |

**`shortSpan(ms)`：** 膠囊的 `2天`、`3時`、`45分` 是持續時間，不是時間戳。**不照規範（A8）：** 規範「時間寫絕對時間」不適用，理由是膠囊量的是停留多久，寫絕對時間反而要讀者自己相減，所以這個函式不改。小於 0 當 0；`ms ≥ 1 天` 寫 `<n>天`，`≥ 1 小時` 寫 `<n>時`，其餘寫 `<n>分`，各自無條件捨去，只寫一個單位。不到一分鐘寫 `0分`。與舊的 `span()` 分開，舊的在 3 刪掉。

**異常原因的判定**照舊：`status_labels.length ≥ 2` 是多狀態，`pulls.length ≥ 2` 是多PR，`unknown_labels` 有東西、或前兩條都不成立，是例外。一筆可以同時有兩個。「多狀態」「多PR」「例外」三個字串只寫在這一支。

**邊界條件：**

| 情況 | 結果 |
|---|---|
| `runs` 是 `null` 或 `ok` 是 `false` | 進行中 `count` 照算，`items` 是空陣列，`failed` 是 `true`，畫面下段寫「讀取失敗」 |
| 進行中有 `count` 但沒有任何一筆有開始時間 | `failed` 是 `false`、`items` 空。這不是讀取失敗，是沒有可輪播的筆，下段寫「沒有可顯示的時間」（Secondary Text） |
| `count` 是 0 | `items` 是空陣列，畫面下段寫「沒有」 |
| `now` 讀不懂 | 時間類膠囊是空字串，排序退到編號 |

`count` 大於 0 而 `items` 是空，只會發生在進行中；畫面靠 `failed` 區分「讀取失敗」與「沒有可顯示的時間」，不再靠 `count` 與 `items` 的組合猜。`failed` 由 `computeCards` 的 `runs` 參數算出，不新增介面，也不改 server。

### 6.2 `StatusCard` 與 `useCarousel` — Full Block

**`StatusCard` 的欄位：** 全部來自 6.1 的 `Card`，另加 `lessSpecs`（待決定旁的「可能少算」，來自 `StatusRow` 既有的 `gaps`）與異常卡的問號按鈕（既有的 `HelpButton block="狀態"`）。圖示沿用現在的 `StateIcon`、`SeverityMajor`、`Warn`，名稱照舊。

**`useCarousel(length, reduced)`：**

| 輸入 | 輸出 |
|---|---|
| 項目數、減少動態效果的旗標 | 目前索引、`pause()`、`resume()`、`next()` |

| 行為 | 做法 |
|---|---|
| 換筆 | 項目數 ≥ 2 且不減少動態效果且沒停住時，每 4000 毫秒前進一格，到尾回第一格 |
| 停 | 滑鼠進入卡、或焦點進入卡（`focusin`）就停；離開卡、焦點離開卡（`focusout` 且新焦點不在卡內）就繼續，從目前這一筆算起，計時重來 |
| 減少動態效果 | 用 `@mantine/hooks` 的 `useReducedMotion`（已在依賴裡）。為真時不計時，索引固定 0，`next()` 仍可用 |
| 資料更新 | 每次輪詢 `items` 會是新陣列。索引依目前那一筆的**編號**重新找；找不到就夾回範圍。不因為資料更新而重設計時，也不回到第一筆 |
| 清除 | 卸載與項目數變成 0 或 1 時清掉計時器 |

換筆與資料更新是兩件事：換筆只改索引；資料更新由首頁既有的輪詢帶來，輪播不觸發它。

**下段的結構：**

| 部分 | 內容 |
|---|---|
| 連結 | 一個 `<a href>`，裡面一行：膠囊、號碼（Mantine `Code`，`fz="xs"`，固定寬度）、標題（一行 `truncate`，外面包 Tooltip，內容是完整標題）。標題是 `null` 時只畫膠囊與號碼，不包 Tooltip |
| 角落 `k/N` | 項目數 ≥ 2 才畫。輪播中是純文字；減少動態效果時是 `<button type="button">`，點了呼叫 `next()` |
| 高度 | 下段固定一行高；換筆時新的一筆從下往上滑進來，舊的往上滑出，容器 `overflow: hidden`，不撐高整張卡 |
| 讀屏 | 下段容器有 `aria-label`「第 k 筆，共 N 筆」；**不用 `aria-live`**。圖示 `Icon` 沿用 `label` |
| 空 | `count` 為 0 寫「沒有」，卡加變淡的 class；`failed` 為 `true` 寫「讀取失敗」（狀態顏色加文字，不只靠顏色），大數字照舊顯示原本讀得到的筆數；`count` 大於 0 而 `items` 空且不是失敗，寫「沒有可顯示的時間」。三種都是 Secondary Text |

**文字角色：**

| 文字 | 角色 |
|---|---|
| 標籤 | Field Label |
| 大數字 | Primary Metric（`fz={24} fw={700}`，等寬數字；警示或超標 `c="red.6"`） |
| 膠囊時間 | Secondary Metric（等寬數字） |
| 「沒有」「讀取失敗」「沒有可顯示的時間」 | Secondary Text |

**卡的結構：** 三段。Header（標籤、圖示、「可能少算」、問號）、Metric（大數字與「筆」，`align="baseline"`）、Footer（下段）。對外的分隔線與下段行為不變。

滑動只靠 CSS（`transform` 與 `transition`），用 `key={number}` 讓換筆時重新掛上。減少動態效果時 CSS 的 `@media (prefers-reduced-motion: reduce)` 把動畫與 transition 關掉，與 JS 那一邊的判斷是同一個來源的兩個保險。

**只靠鍵盤的路：** 下段的 `<a>` 可以用 Tab 到、Enter 開；焦點外框看得見。減少動態效果時 `k/N` 按鈕也在 Tab 順序裡。

**不是連結：** 上段與卡的空白處不是 `<a>`，也沒有 `onClick`。整張卡可以點的設計不做，但上段的 DOM 結構不依賴下段，之後加一層連結不用改上段。

### 6.3 `StatusRow` — Summary Only

保留 `Heading`、`section`、`id="waiting"`、`useStationRuns(now)`。把 `computeCells` 換成 `computeCards`，每張卡畫一個 `StatusCard`。「可能少算」只在待決定卡、放在標籤旁；問號只在異常卡。

### 6.4 樣式 — Summary Only

換掉 `stat-cell`、`stat-sub*`、`is-nosub` 那一組，改成卡與下段的樣式。卡與下段用 Mantine 元件與 props，顏色走色階。樣式檔只留：等寬數字共用 class（`font-variant-numeric: tabular-nums`）、滑動動畫、`prefers-reduced-motion`、窄螢幕的容器查詢。五張同樣大。待決定：底部橘色條加陰影；重大：底部紫色條、圖示方塊紫色（`--sev-s3`，跟重大等級同色）；異常：虛線框；0 筆變淡但對比仍過。外框顏色一律走主題色階：待決定的橘用 `orange`，異常用 `red`，重大用等級的紫色 `--sev-s3`，不另寫死色碼；深色模式有對應值（Requirement 9.1）。

**不照規範（A7）：** R2 的外框（待決定橘、重大紫、異常虛線、進行中與待派工無框）是 requirements 已定的版面，不照規範 Status Card 的四種外框狀態（running blue、warning yellow、error red、idle gray）。理由：廠主在 #469 看過草圖說「好」，兩個畫面的卡長得不一樣是已知的代價。窄螢幕：容器寬度小於一張卡最小寬度的兩倍時一欄五張、每張壓矮，標題仍一行，無橫向捲軸。實際的顏色、間距、字級照 `docs/design-system.md`。

### 6.5 說明 — Summary Only

只改 `CONTEXT.md`：「區塊說明 › 狀態」改寫（上段、下段、輪播、膠囊與排序、停下來、減少動態效果；沒有「副標」「第二行」「有底線的副標可以點」），那一段的時間與倍數用 `HIGH_FACTOR`、`HIGH_MIN_ROUNDS` 現有的措辭（不手寫新的數字）；「這個產品」那一節指畫面上那個框的「格」改成「卡」，並更新第 269 行「在狀態那一格的副標依序列出」。前端與 server 不新增說明文字。

## 7. Data Models

不新增、不修改 `src/shared/model.ts` 的任何型別。`Card` 與 `CardItem` 是 `cells.ts` 內部型別，只在前端用，每次渲染由 `computeCards` 重算，不存。

## 8. System Flows

```mermaid
sequenceDiagram
  participant P as 首頁輪詢
  participant R as StatusRow
  participant K as StatusCard
  participant U as 廠主
  P->>R: tasks、now
  R->>R: computeCards
  R->>K: Card
  K->>K: 每 4 秒換索引
  U->>K: 滑鼠停上去
  K->>K: 停
  U->>K: 點下段
  K->>U: 換 hash，到決定頁或任務頁
```

| 步 | 說明 |
|---|---|
| 輪詢 → 計算 | 資料更新才重算；換索引不重算 `computeCards` |
| 換索引 | 只改 `StatusCard` 的 state |
| 點下段 | 只改 `location.hash`，不送請求 |

## 9. Testing Strategy

| 層 | 驗什麼 |
|---|---|
| `cells.test.ts`（純函式） | 五張卡各自的收錄、排序、膠囊、相同值編號小的在前、`shortSpan` 的邊界（59 秒、60 秒、59 分、60 分、23 時、24 時）、警示剛好等於 `typical × HIGH_FACTOR` 與少一毫秒、`runs` 為 `null` 與 `ok: false`（`failed` 為 `true`）、有 `count` 但沒有開始時間（`failed` 為 `false`）、0 筆、標題為空 |
| `cells.seed.test.ts` | 從 `seed/` 讀，不寫死筆數（`docs/tech-spec.md` 測試慣例）：每張卡的 `items.length` 等於從 seed 算出的預期 |
| `standing.test.tsx`（假計時器） | 4 秒換一筆、到尾回頭、一筆不輪播、滑鼠進入與離開、焦點進入與離開、`matchMedia` 設成減少動態效果時不輪播且 `k/N` 是按鈕、點按鈕換筆、換筆時 `fetch` 呼叫次數不變、點下段前後沒有非 GET 請求、`k/N` 在一筆時不出現、資料更新時索引跟著編號 |
| 結構 | 卡的上段與空白處沒有 `<a>`；沒有 `aria-live`；原始碼找不到「副標」 |
| 說明 | `statusHelp.test.ts`：說明含「輪播」「停」「減少動態效果」，不含「副標」「第二行」 |
| 深色與窄螢幕 | 單元測試看不到對比與版面。靠驗證站的證據：深色、窄螢幕、減少動態效果各一組 |

**Requirement 9 的 AC 1 的對比：** 樣式裡的顏色一律走變數，測試掃 `styles.css` 裡卡的樣式沒有寫死的色碼（與現有樣式測試的作法一致）；實際對比由證據看。

## 10. Integration & Migration Notes

1 → 2 → 3，4 隨後。每一塊合併後 `factory-checks` 都過：

- 塊 2 只新增函式，不動呼叫端。
- 塊 3 同一個 PR 內換呼叫端、刪 `computeCells`、刪舊樣式與舊測試。
- 塊 4 只動 Markdown 與它的測試。塊 3 與塊 4 之間，畫面已是新的而 `CONTEXT.md` 還寫副標，只持續到塊 4 合併。

沒有 server 變更，沒有資料搬移，沒有新環境變數。回滾就是 revert 塊 3。

## 11. Open Questions / Risks

| # | 項目 | 定的做法 | 錯了會怎樣 |
|---|---|---|---|
| 1 | 進行中 `k/N` 的 N | N 是下段能輪播的筆數，不是大數字（沒有開始時間的不輪播，見 requirements 問題 1） | 大數字 5、角落 `1/3` 會看起來對不上；廠主若要對上，要補一條說明或改成把沒有時間的也放進下段 |
| 2 | 重大卡 `place` 為 `null` | 膠囊寫「—」 | 無 |
| 3 | 進行中、待派工等多張卡同時輪播，各自計時 | 互不等待（Requirement 5.4），不同步 | 同一刻可能有幾張同時滑動，視覺略忙；要錯開要另外定 |
| 4 | 輪詢更新時剛好在滑動 | 依編號重找索引，不重設計時 | 極端情況（那一筆剛好消失）換到下一筆時沒有滑動動畫 |
| 5 | 設計系統 #468 | 文字角色、排版、資料呈現、寫法以規範為準；版面、外框的顏色語意與 R2 以 requirements 為準；兩者版面也衝突時實作站在 `_偏離原計畫_` 寫出來 | 兩者衝突卻沒寫出來，審查站會標出 |

沒有會改範圍的未決事項。

## 12. Requirements Traceability

| 驗收條件 | 對到哪一塊 |
|---|---|
| R1.1–1.5 卡的版面、圖示、順序 | 6.2 `StatusCard`、6.3 `StatusRow`、6.4 樣式 |
| R2.1–2.5 強調、0 筆變淡 | 6.4 樣式、6.2（空狀態） |
| R3.1–3.6 下段一次一筆 | 6.2 下段結構、6.1 `CardItem` |
| R4.1–4.8 膠囊與排序 | 6.1 `computeCards`、`shortSpan` |
| R5.1–5.5 輪播 | 6.2 `useCarousel`、下段結構 |
| R6.1–6.7 停下來、減少動態效果、讀屏 | 6.2 `useCarousel`、下段結構 |
| R7.1–7.5 點去哪裡 | 6.1（`href`）、6.2（下段連結、非連結區） |
| R8.1–8.3 彙總字拿掉、可能少算、問號 | 6.3 `StatusRow`、6.2 |
| R9.1–9.4 深色與窄螢幕 | 6.4 樣式 |
| R10.1–10.5 說明 | 6.5 說明 |
| R11.1–11.3 不改狀態、讀不到 | 6.1 邊界條件、6.2 資料更新、8 System Flows |

| 塊 | 滿足的驗收條件 |
|---|---|
| 6.1 | R3 的欄位、R4、R7 的連結、R11.2、R11.3 |
| 6.2 | R1、R2、R3、R5、R6、R7、R8、R11.1 |
| 6.3 | R1.5、R8 |
| 6.4 | R2、R9 |
| 6.5 | R10 |
| 初始資料（Boundary 1） | 不直接對到驗收條件：它讓驗證站在預覽裡錄得到多筆、很長的標題、兩個異常原因，是 R3、R4、R5 的證據前提 |

Boundary 1 對不到驗收條件，它是證據的前提而不是需求本身，已在上表寫明。
