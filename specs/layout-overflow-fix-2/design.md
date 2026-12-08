# 設計文件 — layout-overflow-fix-2

## 1. Overview

修 #316 上線之後還在的三處版面：決定頁先後圖整張沒畫出來、決定頁右欄兩顆按鈕被壓扁、產線頁關卡卡片標題只剩三個字且等待標籤超出框。全部是 `src/web/styles.css` 與一個元件的小改動。不改 server、資料與動作。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 先後圖在 1440／1280／1024 寬都畫得出來，放不下就在框內捲動 | 加寬關卡那一排，或改 `.map-grid` 的欄數 |
| 右欄按鈕字完整、高度跟著行數 | 改按鈕的文案、顏色、順序 |
| 關卡卡片標題最多兩行，標籤不超出框 | 手機 390 寬、其他頁 |
| 初始資料看得到這三處 | 新增或改 `seed/` 的任務 |

## 3. Boundary Commitments

| # | Boundary | 一句話 |
|---|---|---|
| 1 | 決定頁先後圖 | 讓先後圖有明確的畫布大小，外框捲動 |
| 2 | 決定頁右欄按鈕 | 蓋掉 Mantine 按鈕的固定高度與裁切 |
| 3 | 產線頁關卡卡片 | 標題獨占一行、兩行截斷，標籤可換行 |

三塊彼此獨立，各改不同的選取器，排序不影響。第 1 塊先做，因為它是整張圖不見，最重。

## 4. Architecture

純前端顯示改動。資料流不變：server 算好 `Task`，元件畫出來。樣式是建置時產出的靜態 CSS。不碰憑證與資料來源。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/web/relations/BlockedGraph.tsx` | 改：ReactFlow 外加一層有明確寬高的容器 | 1 |
| `src/web/relations/BlockedGraph.test.tsx` | 改：斷言畫布容器的寬高 | 1 |
| `src/web/styles.css` | 改：`.blocked-flow`、`.decision-right` 的按鈕規則、`.map-box .task-link`、`.map-box .task-title`、`.map-box .age-badge` | 1、2、3 |
| `src/web/actions/actions.test.tsx`（或既有的樣式規則測試） | 改：斷言按鈕規則 | 2 |
| `src/web/map/map.test.tsx`（或既有的樣式規則測試） | 改：斷言卡片規則 | 3 |

第 2、3 塊的測試檔名以實作站在 repo 裡找到的既有測試為準；沒有就放進同目錄最近的一份。

## 6. Components & Interfaces

### 6.1 決定頁先後圖 — Full Block

欄位來源：

| 欄位 | 從哪來 |
|---|---|
| 框、邊、整張圖的 `width`、`height` | `graph(tasks, relations)` 回的 `Drawn`（`relations/graph.ts`，既有） |
| 內層最小高度 | `FLOW_HEIGHT`（`BlockedGraph.tsx`，既有，320） |

成因（讀 code 的推測，實作站先量證實）：`ReactFlow` 的 `width`、`height` 屬性只管初始尺寸，真正的 `.react-flow` 容器是 `width: 100%; height: 100%`，量的是父層。`.blocked-flow` 只有 `overflow: auto`，沒有高度，內容高度是 0，所以標題下面一片空白。#316 拿掉「放不下」錯誤字樣時，只改了屬性，沒給父層高度。

做法：`ReactFlow` 外面包一個 `div`，行內樣式寫死 `width: g.width`、`height: max(FLOW_HEIGHT, g.height)`。`.blocked-flow` 保持外框，`overflow: auto`、`max-width: 100%`。其他 ReactFlow 屬性不動：不能拖、不能縮放、`defaultViewport` 不縮放。

邊界條件：

- 0 個框時整區不畫（既有，不動）。
- 圖比外框小時不出現捲軸。
- 圖比外框大時，捲到底能看到最後一個框與它的邊。
- 框內編號維持 15px。

### 6.2 決定頁右欄按鈕 — Full Block

欄位來源：兩顆按鈕的字來自 `Merge.tsx`（「合併 PR #N」）與 `StepBack.tsx`（「從 {from} 退回 {to}」，`from`、`to` 來自 `stepBackOf(task)`），都既有，文字不改。

成因（推測，實作站先量證實）：`.decision-right button` 已寫 `height: auto`，但 Mantine 的按鈕在內層 `.mantine-Button-inner`、`.mantine-Button-label` 還有自己的高度與 `overflow: hidden`，label 的行高被內層固定高度裁掉。

做法：在 `.decision-right` 底下蓋掉按鈕的高度來源 —— 按鈕設 `--button-height: auto` 與 `min-height` 等於一行字加上下留白；`.mantine-Button-inner` 與 `.mantine-Button-label` 設 `height: auto`、`overflow: visible`、`white-space: normal`、`line-height` 不被壓。保留 `overflow-wrap: anywhere` 與 `max-width: 100%`。

邊界條件：字很長換成兩行以上時，按鈕撐高，不裁。右欄不出現水平捲動。

### 6.3 產線頁關卡卡片 — Full Block

欄位來源：

| 欄位 | 從哪來 |
|---|---|
| 編號 | `Task.number`（`TaskLink` 的 `.task-no`，既有） |
| 標題 | `Task.title`（`.task-title`，既有；全文已在 `<a title>`） |
| 等級 | `SeverityBadge` 的 `.sev`（既有） |
| 等待標籤 | `AgeBadge` 的 `.age-badge`（既有，`ageOf`） |
| 狀態圖示 | `StateIcon` 的 `.state-icon`（既有） |

介面不變，只改 `.map-box` 底下的樣式：

| 決定 | 做法 |
|---|---|
| 標題獨占一行，最多兩行 | `.map-box .task-title` 設 `flex: 1 1 100%`、`white-space: normal`、`display: -webkit-box`、`-webkit-line-clamp: 2`、`overflow: hidden`。標題在第一列，圖示、編號、等級、等待標籤在第二列（圖示的 `order` 改成 2） |
| 標籤不超出 | `.map-box .age-badge` 改成 `flex: 0 1 auto`、`min-width: 0`、`max-width: 100%`、`white-space: normal`、`overflow-wrap: anywhere`。放不下同一行就整個標籤換到下一行並自己換行 |
| 滑過看全文 | 不改。`<a title="#N 標題">` 已有 |
| 卡片寬度 | 不改，`.map-grid` 八欄不動 |

邊界條件：標題一個字、很長的字（無空白）、等待超過 300 天（`seed/` 的 #104 到 #106 等了約 330 天）三種都要在框內。`.map-box` 的 `overflow: hidden` 保留。

## 7. Data Models

不新增、不改任何型別。

## 8. System Flows

不變。每一個改動都在畫出來的那一刻，不碰請求流程。

## 9. Testing Strategy

| 改動 | 測試 |
|---|---|
| 先後圖 | `BlockedGraph.test.tsx`：9 個框時畫布容器的行內寬高等於 `g.width` 與 `max(FLOW_HEIGHT, g.height)`；沒有「放不下」字樣 |
| 右欄按鈕 | 樣式規則測試：`.decision-right` 底下按鈕與 label 的規則含 `height: auto`、`overflow: visible` |
| 關卡卡片 | 樣式規則測試：`.map-box .task-title` 含兩行截斷、`.map-box .age-badge` 可換行 |
| 版面本身 | 單元測試量不到。驗證站在 seed 模式用 Playwright，1440、1280、1024 寬開 `#/decide/110` 與 `#/`，量子元素有沒有超出父框、按鈕的 `scrollHeight` 是否大於 `clientHeight`，並錄畫面 |

## 10. Integration & Migration Notes

三塊獨立，任何順序都行，每一塊合併後 `factory-checks` 都過。不需要遷移。

## 11. Open Questions / Risks

| | |
|---|---|
| 兩個成因是讀 code 推測的 | 實作站先在 seed 模式量實際原因再改；不一樣就在 `tasks.md` 寫 `_偏離原計畫_` |
| 版面沒有單元測試能量 | 靠驗證站的量測與錄影。證據缺了廠主看得出來 |
| 關卡卡片寬度與標題字數 | requirements 的「要廠主回答」兩題。沒答之前照建議：兩行、不加寬 |
| Mantine 的內部 class 名稱可能隨版本變 | 蓋樣式用 `.mantine-Button-*` 的穩定 class，不用雜湊名 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| 1.1 到 1.5 | 6.1 |
| 2.1 到 2.4 | 6.2 |
| 3.1 到 3.6 | 6.3 |
| 4.1、4.2 | 不改資料：`seed/` 已有 #110 的先後關係與 #104 到 #106 的 300 天以上等待，驗證站讀得到；`scripts/seed-verify.mjs` 既有檢查已守住 |
