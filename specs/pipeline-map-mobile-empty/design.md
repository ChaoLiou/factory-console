# 設計文件 — pipeline-map-mobile-empty

## 1. Overview

#367 讓沒有任務的那一條帶固定排八欄、框名橫寫。畫面寬 519px 以下時，一欄只有三十幾像素，框名超出框，被 `overflow: hidden` 切掉。這一筆只在 519px 以下改空帶的排法：一排兩框，框名橫寫（requirements 的方案 B，ui/b-two-per-row.html）。

只改 CSS 與它的字串斷言。不改資料、不改元件、不改預覽情境。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 519px 以下，空帶改成兩欄，框名橫寫完整顯示 | 520px 以上的空帶（維持八欄） |
| 360、390、430 不出現水平捲動 | 有任務的帶（維持 #334 的寬度規則） |
| 空帶每一框仍顯示框名與 0 | 卡片、圖例、展開鈕 |
| | 新增或修改預覽情境 |

## 3. Boundary Commitments

| # | Boundary | 內容 | 能不能獨立合併 |
|---|---|---|---|
| 1 | 手機空帶排法 | `styles.css` 加一段 `max-width: 519px` 的規則；字串斷言 | 能。只動 CSS 與測試，520 以上畫面不變 |

只有一塊，因為它是一段 CSS 規則加它的測試，拆開沒有東西可以單獨驗。

## 4. Architecture

```mermaid
flowchart LR
  A[PipelineMap] --> B[map-grid data-band-empty]
  B --> C[map-box data-resting]
  D[styles.css 520 以上] --> B
  E[styles.css 519 以下] --> B
```

| 節點 | 說明 |
|---|---|
| PipelineMap | 既有，不動。空帶已經輸出 `data-band-empty` 與 `data-resting` |
| 520 以上規則 | 既有。八欄、`grid-column: var(--col) / span var(--span)` |
| 519 以下規則 | 新。只覆寫空帶：兩欄，框不再照 `--col`、`--span` 放 |

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/web/styles.css` | 改。在 `.map-box[data-resting]` 之後加 `@media (max-width: 519px)` 一段 | 1 |
| `src/web/map/mapLayoutStyles.test.ts` | 改。加字串斷言 | 1 |

不動：`PipelineMap.tsx`、`layout.ts`、`contract.json`、`src/shared/`、`seed/`。

## 6. Components & Interfaces

### 6.1 手機空帶排法（Summary Only，Boundary 1）

在 `max-width: 519px` 的條件下：

| 選擇器 | 規則 |
|---|---|
| `.map-grid[data-band-empty]` | `grid-template-columns: repeat(2, minmax(0, 1fr))` |
| `.map-grid[data-band-empty] .map-box[data-resting]` | `grid-column: auto`，讓框依序排進兩欄；`overflow-wrap: anywhere` 讓長框名換行而不是被切 |

沒有畫面欄位是新來源：框名、0 都是既有輸出（`Cell.box`、`tasksInBox(...).length`），元件不動。用 `grid-column: auto` 蓋掉 inline 的 `--col`／`--span`，所以不用改 `layout.ts`。

框高：空帶的框沿用既有 `min-height`，不再給固定高度，換行後框自己長高。

## 7. Data Models

沒有改。

## 8. System Flows

不新增輪詢、計時器或請求。這一塊是純 CSS，由瀏覽器依畫面寬度套用，沒有執行成本。畫面寬度跨過 520px 時，瀏覽器自動換規則。

## 9. Testing Strategy

| 驗什麼 | 怎麼驗 |
|---|---|
| CSS 有 `max-width: 519px` 的區塊，內含 `.map-grid[data-band-empty]` 的 `repeat(2, minmax(0, 1fr))` | `mapLayoutStyles.test.ts` 字串斷言 |
| 該區塊內 `data-resting` 有 `grid-column: auto` | 同上 |
| 八欄那條規則仍在、不在 media 區塊裡（520 以上不變） | 同上 |
| 360、390、430 的 16 框框名不被切、無水平捲動；520 以上不變 | **驗證站證據**：jsdom 沒有排版。用 `?seed-board=empty` 與 `?seed-board=bottom-empty` |

## 10. Integration & Migration Notes

只有一塊，直接合併。合併後 `npm test`、`npm run build` 要過。沒有資料遷移。

## 11. Open Questions / Risks

預先核准在，下面一題沒有人回答之前照預設做。

| # | 問題 | 預設 |
|---|---|---|
| 1 | 方案 A（直寫）或 B（一排兩框） | B。廠主還沒答，照 requirements 的建議。要改 A 就在任務上說；`ui/a-vertical.html` 已刪，從 git 歷史找得回來 |

| 風險 | 緩解 |
|---|---|
| jsdom 沒有排版，字串斷言看不出有沒有被切 | 實際寬度交給驗證站證據 |
| 比 519 小但框名更長的情況 | `overflow-wrap: anywhere` 讓它換行，不被切 |
| 空帶變高（上 2 排、中 4 排、下 2 排） | 手機本來就往下捲；這是方案 B 已知的代價 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| 1.1 519 以下空帶框名完整 | 6.1 |
| 1.2 360、390、430 的 16 框 | 6.1、第 9 節驗證站證據 |
| 1.3 不水平捲動 | 6.1（`minmax(0, 1fr)`）、第 9 節驗證站證據 |
| 2.1 520 以上維持八欄 | 第 4 節（既有規則不動）、第 9 節 |
| 2.2 有任務的帶不變 | 6.1（只選 `[data-band-empty]`） |
| 2.3 空帶仍顯示框名與 0 | 6.1（元件不動） |

塊對得到驗收條件：6.1 出現在上表。
