# 設計文件 — pipeline-map-dynamic

## 1. Overview

產線頁（`#/`）的產線圖現在是三條帶、每條八欄等寬，框的跨欄寫死在 `src/web/map/layout.ts`。這一筆改三件事：

1. 框寬照筆數動態分配，沒單的框縮成 40px 直欄，每一框可以手動展開。
2. 框裡的任務卡片改成畫面稿 B 的樣子，每一框最多列 3 張。
3. 圖例換成畫面稿 B 的一排。

只改前端的圖。不改任何 server 介面、資料模型、GitHub 事件。畫面的依據是 `ui/ref/rules.md`（名分「照做」，不重畫）。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 三條帶的框寬照筆數分 | 現況列、右欄「等你決定」 |
| 展開鈕，只存在前端記憶體 | 記住展開狀態（requirements 第 1 題的建議：不記住） |
| 新卡片、每框最多 3 張 | 手機版產線圖（第 2 題的建議：不改） |
| 圖例換成畫面稿的 | 「不做」框改成列 3 張（第 3 題的建議：維持只放數量） |
| 初始資料檢查補上關卡上等很久的那一種 | 框的分帶與順序 |

## 3. Boundary Commitments

| # | Boundary | 內容 | 能不能獨立合併 |
|---|---|---|---|
| 1 | 初始資料檢查 | `seed:verify` 補上 requirements 第 4 條的四種情況。`seed/` 現有資料大多已涵蓋，只補沒檢查到的 | 能。只動 `scripts/` |
| 2 | 寬度與展開 | 版面從八欄格線改成每條帶一排可換行的 flex；寬度份數、40px 直欄、展開鈕與外圈藍框 | 能。框裡仍用舊卡片，只是框寬變了 |
| 3 | 卡片與圖例 | 新卡片、每框最多 3 張、新圖例，拿掉舊卡片專用的樣式 | 排在 2 之後。兩塊都改 `PipelineMap.tsx` 與 `styles.css` |

## 4. Architecture

```mermaid
flowchart LR
  A[Home] --> B[PipelineMap]
  B --> C[BoxView]
  C --> D[MapCard]
  B --> E[MapLegend]
  B --> F[layout.ts]
  C --> F
```

| 節點 | 說明 |
|---|---|
| Home | 既有。把 `tasks`、`now`、`onPick` 交給 PipelineMap，不改 |
| PipelineMap | 既有。多持有一份「展開了哪幾框」的記憶體狀態 |
| BoxView | 既有。多畫展開鈕，寬度由 CSS 變數決定 |
| MapCard | 新。取代框裡的 `TaskLink compact` |
| MapLegend | 新。取代 `map-foot` 裡的四個舊圖例 |
| layout.ts | 既有。算份數，不再記欄位 |

寬度全部由 CSS 做，TypeScript 只決定每框的份數與有沒有展開。資料流向不變，圖仍是 `tasks` 的純函式，加上一份只存在記憶體的展開集合。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `scripts/seed-verify.mjs` | 改。補檢查 | 1 |
| `src/web/map/layout.ts` | 改。拿掉 `COLUMNS`、`col`、`span`；加 `weightOf`、`toggleExpanded` | 2 |
| `src/web/map/layout.test.ts` | 改。不再驗欄位；驗份數與展開切換 | 2 |
| `src/web/map/PipelineMap.tsx` | 改。展開狀態、展開鈕、帶的容器 | 2、3 |
| `src/web/styles.css` | 改。`.map-grid`、`.map-box` 與展開、直欄；卡片與圖例 | 2、3 |
| `src/web/map/mapLayoutStyles.test.ts` | 改。「站卡片與任務列」那一組換成新規則 | 2、3 |
| `src/web/Home.test.tsx` | 改。第 138–195 行附近驗格線與 `cap` 的斷言 | 2、3 |
| `src/web/standing/standing.test.tsx`、`src/web/severity/severity.test.tsx` | 改。只動會因為卡片結構變而紅的斷言 | 3 |
| `src/web/map/MapCard.tsx`、`MapCard.test.tsx` | 新 | 3 |
| `src/web/map/MapLegend.tsx` | 新 | 3 |
| `src/web/state/AgeBadge.tsx` | 改。加 `ageShort`（「332天」「9時」） | 3 |
| `src/web/map/StationList.tsx` | 改。`TaskLink` 拿掉 `compact`（只有產線圖用過它） | 3 |

不動：`src/shared/`、`src/server/`、`seed/`、`.factory/contract.json`。

## 6. Components & Interfaces

### 6.1 layout.ts（Full Block）

| 項目 | 說明 |
|---|---|
| `Cell` | 留 `box`、`row`、`cap`、`owner`、`note`。拿掉 `col`、`span` |
| `cap` | 每一框 3，只有「不做」是 0（維持只放數量）。在 Boundary 3 改，Boundary 2 不動它 |
| `weightOf(count, expanded)` | 回傳份數。`count` 是 0 回傳 0（表示直欄，不分寬度）。`expanded` 是 true 回傳 7。其他回傳 `min(max(count, 1), 6)` |
| `toggleExpanded(set, box)` | 回傳新的 `ReadonlySet<Box>`，在裡面就拿掉、不在就加進去。不改傳進來的那一份 |

展開的份數用 7，是「最多 6 份」再加 1，所以展開的那一框在同一條帶裡一定最大（Requirement 3 第 3 條）。

### 6.2 BoxView 與 PipelineMap（Full Block）

PipelineMap 用 `useState<ReadonlySet<Box>>` 存展開的框，初始是空集合。重整就回到空，不寫 `localStorage`、不改網址。

BoxView 多收 `expanded: boolean` 與 `onToggle: () => void`。

| 畫面上的東西 | 從哪來 |
|---|---|
| 框名 | `Cell.box`（既有） |
| 筆數（「N 筆」「N 筆等你」） | `tasksInBox(tasks, box).length` 與 `place.state`（既有，`BoxView` 現在就這樣算） |
| 份數 | `weightOf`（新），寫成 inline 的 `--w` |
| 是否展開 | PipelineMap 的集合；`tasks.length === 0` 時一律當沒展開 |
| 展開鈕的 `aria-label` | 「展開<框名>」／「縮回<框名>」，由 `expanded` 與 `Cell.box` 組出來 |
| 框是否直欄 | `tasks.length === 0`，輸出 `data-empty` |

結構：

| 區 | 內容 |
|---|---|
| 框頭一列 | 框名按鈕（既有，`onPick`）與展開鈕（新，兩顆是兄弟，不是巢狀）。展開鈕只呼叫 `onToggle` |
| 卡片 | 最多 `cap` 張，其餘一個「＋N 筆」按鈕（既有，`onPick`） |
| 說明 | `Cell.note`（既有）。直欄時不畫 |

兩顆按鈕是兄弟，所以按展開鈕不會冒泡到框名按鈕（Requirement 3 第 9 條）。展開鈕不呼叫任何 `fetch`、不改任何標籤。

沒單的框（直欄）：框名直寫、下面寫 0、沒有展開鈕、沒有圖示、沒有說明。框名按鈕仍在（讓圖下面的清單照舊可選，那一份清單這一筆不動）。

### 6.3 MapCard（Full Block）

取代框裡的 `TaskLink compact`。圖下面的清單（`StationList`）與其他頁仍用 `TaskLink`，不動。

整張卡片是一個連到 `#/task/<編號>` 的連結，`title` 是 `#編號 標題` 全文（Requirement 2 第 4 條）。

| 卡片上的東西 | 從哪來 |
|---|---|
| 左邊 4px 色條 | `task.severity.level`（`SeverityView`，既有）。五種：重大 `--sev-s3`、重要 `--sev-s2`、留意 `--sev-s1`、一般 `--sev-sub`、還沒分級是 `--sev-sub` 的虛線條紋（`level` 是 `null`） |
| 狀態點 | `task.place.state`，用既有的 `StateIcon compact`（形狀不同，不只靠顏色，`aria-label` 有狀態字） |
| `#編號` | `task.number` |
| 等級符號 | `task.severity.level`：重大「▲」、重要「△」、還沒分級「?」，留意與一般沒有符號（見第 11 節第 1 題）。符號旁沒有字，等級名在卡片的 `aria-label` |
| 右邊等待時間 | `place.since` 與 `now`，用既有 `ageOf` 取色階，新增 `ageShort(now, since)` 取短字（≥1 天「N天」、≥1 小時「N時」、其他「N分」、讀不懂「?」）。顏色用既有的 `age-dark`、`age-orange`、`age-gray` |
| 標題 | `task.title`，CSS 兩行截斷（`-webkit-line-clamp: 2`） |

等待時間只在 `place.state === "waiting"` 時畫，其餘沒有（與現有 `TaskLink` 一致；工人跑中與排隊的任務沒有「等了多久」的意義）。見第 11 節第 2 題。

所有欄位都有既有的來源，沒有新增欄位或介面。

### 6.4 MapLegend（Summary Only）

一排：三種狀態（既有 `StateIcon` 非 compact，帶字）、四級加未分級的色條小樣、等待兩色（`age-dark`「≥1 天」、`age-orange`「≥4 小時」）。拿掉舊的「有任務等你」「工人跑中」「異常」「▲ 重大：紫色外框與標籤」。「已完成 N 筆 →」連結留在同一列右邊。

### 6.5 styles.css（Summary Only）

| 規則 | 值 |
|---|---|
| `.map-grid` | `display: flex; flex-wrap: wrap; gap: 8px` |
| `.map-box` | `flex: var(--w) 1 0; min-width: 150px` |
| `.map-box[data-empty]` | `flex: none; width: 40px; min-width: 0`，框名 `writing-mode: vertical-rl` |
| `.map-box[data-expanded]` | `min-width: 320px`，外圈藍框（`box-shadow`，不改邊框粗細，卡片不跳動；亮暗各一個藍） |
| `.map-grid[data-has-expanded] .map-box:not([data-empty]):not([data-expanded])` | `min-width: 110px` |
| `.map-box` | 保留 `overflow: hidden`、`min-width` 以外的既有規則 |

換行是刻意的：1024 寬時一條帶放不下八個 150px 的框，換行讓每一框仍然不窄於 150px 而且整張圖不出現水平捲動（Requirement 1 第 4、5 條同時成立）。見第 11 節第 3 題。

### 6.6 seed-verify（Summary Only）

`seed/` 現有資料已含：一框 30 筆以上、標題 60 字以上、等超過 300 天的任務（`layout-overflow-fix` 補的）。這一筆補檢查：一條帶裡有框有任務也有框沒任務；等超過 300 天的任務落在關卡框裡。不新增 `seed/` 的檔案，除非檢查失敗才補。

## 7. Data Models

沒有改。不新增型別、不改 `src/shared/model.ts`。展開集合是 `ReadonlySet<Box>`，只在 `PipelineMap` 的 state 裡。

## 8. System Flows

| 動作 | 發生什麼 |
|---|---|
| 載入首頁 | `tasks` 到，PipelineMap 算每框筆數與份數，CSS 分寬度。展開集合是空 |
| 按展開鈕 | `toggleExpanded` 產生新集合，重畫。沒有請求 |
| 再按一次 | 同上，那一框縮回 |
| 重整 | 集合消失，回到預設 |
| 按框名、按「＋N 筆」 | 照舊呼叫 `onPick`，圖下面換清單 |

## 9. Testing Strategy

| 驗什麼 | 怎麼驗 |
|---|---|
| `weightOf` 的邊界：0、1、6、7、展開 | `layout.test.ts` |
| `toggleExpanded` 不改原集合 | `layout.test.ts` |
| 沒單的框有 `data-empty`、寫 0、沒有展開鈕 | `PipelineMap` 元件測試 |
| 展開鈕的 `aria-label` 切換，按了不觸發 `onPick` | 元件測試 |
| 同時展開兩框 | 元件測試 |
| 卡片欄位與順序、標題 `title` 是全文、等待時間只在 waiting 出現 | `MapCard.test.tsx` |
| 每框最多列 3 張，其餘「＋N 筆」，按了 `onPick` | `Home.test.tsx` |
| CSS 規則（`min-width`、`flex-wrap`、`data-empty` 的寬度） | `mapLayoutStyles.test.ts`，用現有的 `block()` |
| 初始資料 | `npm run seed:verify` |
| 實際寬度（150、110、320、40px，1440／1280／1024 無水平捲動） | **驗證站證據**：jsdom 沒有排版，測不到 |

## 10. Integration & Migration Notes

上線順序：Boundary 1、2、3 依序合併。每一塊合併之後 `npm test`、`npm run build`、`npm run seed:verify` 都要過。Boundary 2 合併之後框內暫時還是舊卡片，這是預期的。沒有資料遷移。

## 11. Open Questions / Risks

`approved` 是預先核准設的。下面三題沒有人回答之前，照預設做；廠主要改，在任務上說，開一筆新任務。

| # | 問題 | 預設 |
|---|---|---|
| 1 | 畫面稿說等級符號是「▲、△、?」，五個等級只有三個符號，沒說誰對哪個 | 重大 ▲、重要 △、還沒分級 ?，留意與一般沒有符號（色條與 `aria-label` 仍區分） |
| 2 | 畫面稿的例子「332天」「9時」都是等廠主的任務，沒說跑中與排隊要不要顯示 | 只有 waiting 顯示 |
| 3 | 1024 寬、一條帶的八框都有任務時，每框 150px 放不下一排 | 換行成兩排，不縮到 150px 以下。要一排的話只能縮窄或水平捲動，兩者都違反 Requirement 1 |

風險：

| 風險 | 緩解 |
|---|---|
| jsdom 沒有排版，寬度規則測不到 | 寬度交給驗證站證據；CSS 規則用字串斷言守住 |
| `.map-box` 與 `.task-link` 的舊樣式與別處共用 | 卡片是新元件、新 class，舊 `.task-link` 的規則留給圖下面的清單 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| 1.1、1.6 沒單的框 40px 直欄 | 6.2（`data-empty`）、6.5 |
| 1.2 省下的寬度分給有單的框 | 6.5（`flex: var(--w) 1 0`） |
| 1.3 份數 1 到 6 | 6.1（`weightOf`） |
| 1.4 最窄 150px | 6.5（`min-width: 150px`） |
| 1.5 不水平捲動 | 6.5（`flex-wrap`）、第 11 節第 3 題 |
| 1.7 三種桌面寬度 | 6.5、第 9 節驗證站證據 |
| 2.1 4px 色條 | 6.3 |
| 2.2 第一行四樣 | 6.3 |
| 2.3 標題兩行 | 6.3 |
| 2.4 滑過看全文 | 6.3（`title`） |
| 2.5 三色 | 6.3（`ageOf`、既有 class） |
| 2.6 每框最多 3 張 | 6.1（`cap`）、6.2 |
| 2.7 「＋N 筆」照舊 | 6.2 |
| 2.8 圖例 | 6.4 |
| 3.1、3.2、3.8 展開鈕 | 6.2 |
| 3.3 展開的樣子 | 6.1（7 份）、6.5 |
| 3.4 其他讓到 110px | 6.5（`data-has-expanded`） |
| 3.5、3.6 再按縮回、可同時多框 | 6.1（`toggleExpanded`）、6.2 |
| 3.7 只改畫面 | 6.2、第 7、8 節 |
| 3.9 不觸發框名 | 6.2（兩顆是兄弟） |
| 4.1–4.4 初始資料 | 6.6 |

塊對得到驗收條件：6.1 到 6.6 每一塊都出現在上表。
