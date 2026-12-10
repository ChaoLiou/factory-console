# 設計文件 — legend-holding-unlinked

## 1. Overview

圖例補兩個記號：「在等」與「關聯未知」。沙漏的底色改成與待派工相同。三處（卡片、圖例、站別抽屜）都經由同一個 `StateIcon` 元件與 `.state-icon.holding` 樣式畫沙漏，所以換色只改一處樣式。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| `MapLegend` 的第一組加 `holding`、`unlinked` | 動「時」「天」 |
| `.state-icon.holding .state-glyph` 的亮色與深色底色改成與 `.queued` 相同 | 動 `.state-icon.unlinked` 的藍綠色 |
| | 動筆數算法與卡片的虛線框 |

## 3. Boundary Commitments

| Boundary | 內容 |
|---|---|
| 1. 圖例與沙漏換色 | 圖例加兩項、沙漏換色、測試。一塊做完，合併後 CI 仍綠 |

只有一塊：兩處改動合起來不到三十行，拆開反而讓中間狀態圖例與顏色對不上。

## 4. Architecture

不新增元件、型別、資料來源。`StateIcon` 的 `LOOK` 表已有 `holding` 與 `unlinked` 的圖示與文字，圖例直接用它，所以圖例與卡片不會不一致。

## 5. File Structure Plan

| 檔案 | 改什麼 |
|---|---|
| `src/web/map/MapLegend.tsx` | 第一組加兩個 `StateIcon` |
| `src/web/styles.css` | `.state-icon.holding .state-glyph` 的兩個底色 |
| `src/web/map/MapCard.test.tsx` 或 `src/web/Home.test.tsx` | 圖例測試 |

## 6. Components & Interfaces

### MapLegend — Summary Only

第一組由三個變五個，順序：進行中、待決定、待派工、在等、關聯未知（在等緊接待派工，因為它是待派工底下的集合）。

畫面欄位：

| 欄位 | 從哪來 |
|---|---|
| 「在等」圖示與文字 | `StateIcon` 的 `state="holding"`，`LOOK.holding`（既有） |
| 「關聯未知」圖示與文字 | `StateIcon` 的 `state="unlinked"`，`LOOK.unlinked`（既有） |

不需要新欄位或新介面。

### 沙漏樣式 — Summary Only

亮色底色 `#868e96`、深色 `#adb5bd`，與 `.state-icon.queued` 同值。實作時可讓兩條選擇器共用同一組規則，避免日後只改一邊。`.state-icon.unlinked` 不動。

寬度：第一組多兩項，手機寬度靠既有 `.map-legend` 的換行；不新增固定寬度。

## 7. Data Models

無變動。

## 8. System Flows

圖例是靜態內容，沒有輪詢、計時器或請求。多久被叫一次：只在 `PipelineMap` 重繪時；一次做多少事：渲染兩個圖示。不需要請求預算測試。

## 9. Testing Strategy

| 驗什麼 | 怎麼驗 |
|---|---|
| 圖例有「在等」「關聯未知」，且與進行中、待決定、待派工同一組（Req 1.1–1.3） | 元件測試：渲染 `MapLegend`，第一個 `.legend-group` 內有 `.state-icon.holding` 與 `.state-icon.unlinked` |
| 沙漏與待派工同色（Req 2.1、2.2） | 讀 `styles.css` 的測試：`.holding` 與 `.queued` 的亮色、深色底色相同；`unlinked` 仍為 `#0b7285`／`#66d9e8`（Req 3.2） |
| 卡片虛線框與「在等」文字仍在（Req 2.3） | 沿用既有 `MapCard.test.tsx` 的 holding 測試 |
| 「在等」不計入待派工（Req 2.4）、「時」「天」不變（Req 3.1） | 既有測試維持綠，不新增 |
| 無水平捲動（Req 1.4） | 驗證站證據：手機寬度與 1024 寬各錄一次圖例 |
| 預覽錄得到（Req 4.1） | 驗證站證據；預設初始資料已有在等與關聯未知的任務。沒有的話停下來回報 |

## 10. Integration & Migration Notes

單一 PR，沒有上線順序問題，沒有資料遷移。不新增預覽情境，不改 `contract.json`。

## 11. Open Questions / Risks

- 沙漏與待派工同色後，只靠形狀、虛線框與文字分辨。這是廠主的決定，Req 2.3 保住第二個記號。
- 若預設初始資料沒有在等或關聯未知的任務，Req 4.1 要補初始資料。已在第 9 節列為驗證時確認。

## 12. Requirements Traceability

| 驗收條件 | 對到哪一塊 |
|---|---|
| 1.1、1.2、1.3 | MapLegend |
| 1.4 | MapLegend（既有換行） |
| 2.1、2.2 | 沙漏樣式 |
| 2.3、2.4 | 沙漏樣式（不動既有行為，由既有測試守） |
| 3.1、3.2 | MapLegend、沙漏樣式（不動的部分，測試守） |
| 4.1 | 驗證站證據，既有初始資料 |
