# 設計文件 — layout-overflow-fix

## 1. Overview

修控制台有資料時的版面：產線頁現況與站卡片、決定頁先後圖與右欄與證據、兩處原始 Markdown、已完成頁收起來的列、手機回答頁，並把三個狀態圖示換成內嵌 SVG。大部分是 `src/web/styles.css` 與 `src/web/mobile/mobile.css` 的改動，少數幾處改元件。不改任何 server、資料與動作。

## 2. Goals / Non-Goals

| Goals | Non-Goals |
|---|---|
| 14 條清單（A1 到 D）在 1440／1280／1024／390 寬都不超出邊框 | 重新設計版面、配色、資訊多寡 |
| 狀態圖示不依賴 emoji 字型 | 動 `src/server/`、`src/shared/`、任何 API |
| 風險說明與規格內容顯示成排版 | 新增編輯功能；編輯框仍是原始文字 |
| 初始資料含極端情況，驗證站錄得到 | 改產線圖框的 `cap` 與順序 |

## 3. Boundary Commitments

| # | Boundary | 一句話 |
|---|---|---|
| 1 | 極端初始資料 | `seed/` 補上 300 天以上等待、很長的標題、一站 30 筆以上 |
| 2 | 狀態圖示 SVG | `StateIcon` 三個 emoji／字元改成 SVG |
| 3 | 產線頁版面 | 現況五格、站卡片、1024 寬欄位 |
| 4 | 決定頁版面 | 先後圖、證據圖片、右欄、左欄間距 |
| 5 | Markdown 顯示 | 風險說明與規格內容走 `Text` |
| 6 | 已完成頁與手機回答頁 | 收起列的標題、改判的顯示條件 |

第 1 塊排最前，因為後面每一塊的驗證都靠它錄到極端情況。第 2 塊排第二：第 3 塊的現況與任務列都畫 `StateIcon`，圖示換了尺寸才定得下版面。

## 4. Architecture

純前端的顯示改動。資料流不變：server 算好的 `Task` 交給元件，元件畫出來。樣式是建置時產出的靜態 CSS，不插 `<style>`。不碰憑證，不碰資料來源。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `seed/issues.json` | 改：補任務 | 1 |
| `scripts/seed-verify.mjs`、`scripts/seed-verify.test.mjs` | 改：檢查三種極端情況在 | 1 |
| `src/web/state/StateIcon.tsx` | 改：SVG | 2 |
| `src/web/state/state.test.tsx` | 改 | 2 |
| `src/web/styles.css` | 改：`.state-icon`、`.state-glyph`、`.stat-cell`、`.map-stats-row`、`.map-box`、`.box-head`、`.box-count`、`.task-link`、`.age-badge`、`.standing-grid`、`.blocked-flow`、`.decision-layout`、`.risk-note-body`、證據圖片 | 2、3、4、5 |
| `src/web/standing/StatusRow.tsx` | 改：標籤放進該格自己的容器 | 3 |
| `src/web/map/StationList.tsx` | 改：`TaskLink` 的結構，標題以外的標籤不收縮 | 3 |
| `src/web/map/PipelineMap.tsx` | 改：框標題允許換行 | 3 |
| `src/web/relations/BlockedGraph.tsx` | 改：拿掉超出報錯，外框可捲動 | 4 |
| `src/web/relations/BlockedGraph.test.tsx` | 改 | 4 |
| `src/web/decide/DecidePage.tsx` | 改：風險說明改用 `Text` | 5 |
| `src/web/specs/SpecPage.tsx` | 改：文件預設用 `Text` 顯示，加「編輯」切換 | 5 |
| `src/web/history/ThreadTable.tsx` | 改：`summary` 加主單編號與標題 | 6 |
| `src/web/mobile/MobileAnswer.tsx` | 改：不在等回答時不畫改判 | 6 |
| `src/web/mobile/mobile.css` | 視需要改 | 6 |

第 3、4、5 塊都動 `styles.css`，各改各的選取器，不重疊。

## 6. Components & Interfaces

### 6.1 極端初始資料 — Summary Only

在 `seed/issues.json` 補任務，涵蓋：一筆等廠主超過 300 天、一筆標題超過 60 字、同一站 30 筆以上開著的任務。`seed-verify` 加三項檢查，讀 `seed/` 比對，不寫死筆數（見 `docs/tech-spec.md` 測試慣例）。補任務不可以讓既有測試的寫死數字變紅；既有測試已照慣例從 `seed/` 讀。

### 6.2 狀態圖示 SVG — Summary Only

`StateIcon` 的 `LOOK` 把 `glyph` 字串換成三個 SVG path（跟 `PipelineMap` 的 `ICON` 同一種畫法：24 格 viewBox、`currentColor`、描邊）。形狀：工人跑中是三角形，等廠主是人形，排隊是時鐘。外層 `span`、`aria-label`、`title`、`state-text` 不動。

### 6.3 產線頁版面 — Full Block

欄位來源，每一個畫出來的欄位：

| 欄位 | 從哪來 |
|---|---|
| 現況：等廠主筆數 | `waitingTasks(tasks).length`（`PipelineMap.tsx`，既有） |
| 現況：最久的等待 | `ageOf` 與 `AgeBadge`（`state/AgeBadge.tsx`，既有） |
| 現況：重大、其中等你 | `tasks` 的 `severity.level` 與 `place.state`（`Task`，既有） |
| 現況：異常筆數 | `tasksInBox(tasks, "異常")`（既有） |
| 站卡片：站名、筆數 | `Box`（`shared/model.ts`）與 `tasksInBox`（既有） |
| 任務列：編號、標題、等級、等待 | `Task.number`、`Task.title`、`Task.severity`、`Task.place`（既有） |

介面不變，只改結構與樣式：

| 決定 | 做法 |
|---|---|
| 現況五格不直排 | `.stat-cell` 改成可換行的 flex，標籤（`.age-badge`、`.count-warn`）放進格內，`min-width: 0`。`.map-stats-row` 的 `minmax` 下限提高到五格在 1024 寬同排或整格換排都成立（取兩者之一，由實作站量過決定） |
| 任務列只截標題 | `.task-title` 已是 `flex: 1 1 auto; min-width: 0; ellipsis`。問題在 `.sev`、`.age-badge`、`.task-no` 在窄框裡加起來比框寬。站卡片內的 `.task-link` 改成可換行：標題獨佔第一行，編號、等級、等待標籤在下一行 |
| 站名與筆數不被裁 | `.box-head` 允許換行，`.box-name`、`.box-count` 不再 `white-space: nowrap`，`.map-box` 的 `overflow: hidden` 保留但內容不再超出 |
| 1024 寬右欄 | `.standing-grid` 在 1024 寬右欄的清單有明確高度與自己的捲動，不被截在卡片中間 |

邊界條件：一站 30 筆時，`cap` 已經限制畫出的筆數，剩下的是「＋N 筆」按鈕，不改。標題 60 字以上時標題以「…」收尾，滑過有 `title`。

### 6.4 決定頁版面 — Full Block

| 欄位 | 從哪來 |
|---|---|
| 先後圖的框、邊 | `graph(tasks, relations)`（`relations/graph.ts`，既有）回 `boxes`、`edges`、`width`、`height` |
| 證據圖片 | `Text` 的 `img`（`Text.tsx`，既有）；圖片位址已改寫成 `/api/pulls/:number/evidence/*` |
| 右欄按鈕 | `Now`（`detail/Now.tsx`，既有） |

先後圖：`BlockedGraph` 不再比較 `g.height` 與 `FLOW_HEIGHT`，拿掉 `blocked-overflow` 那段錯誤字樣。`.blocked-flow` 的外框改成 `overflow: auto`，內層高度取 `max(FLOW_HEIGHT, g.height)`，寬度取 `g.width`；傳給 `ReactFlow` 的 `width`、`height` 同步。`fitView` 拿掉，改成固定 viewport，不縮放，框裡的編號維持 15px。不變量：這張圖仍然只能看，不能拖、不能縮放。

證據圖片：`.text img, .text video` 設 `max-width: 100%; height: auto`，所在欄 `min-width: 0`。

右欄與間距：`.decision-layout` 三欄都設 `min-width: 0`；右欄按鈕與長字 `overflow-wrap: anywhere`；「現在」欄的 commit 文字單行、`text-overflow: ellipsis`、`title` 放全文；`.decision-left` 的卡片與 `#blocked` 之間加與其他區塊同樣的 `gap`。

邊界條件：只有 1 個框時不出現捲軸；0 個框時整區不出現（既有行為，不動）。

### 6.5 Markdown 顯示 — Summary Only

風險說明：`DecidePage` 的 `<pre className="risk-note-body">` 換成 `<Text pull={p.number}>{body}</Text>`。`Text` 已有的保護不變：不開原始 HTML、外部圖片不載入。`.risk-note-body` 的 `white-space: pre-wrap` 不再需要，換成 `.text` 的 `overflow-wrap: anywhere`，`pre` 與 `code` 區塊 `overflow-x: auto`。

規格內容：`SpecPage` 的三份文件預設用 `Text` 顯示，旁邊一顆「編輯」切到現有的 `SpecEditor`（原始文字）。切換是純前端狀態，不改存檔路徑與 `sha`。`spec.json` 仍是唯讀的程式碼區塊。

### 6.6 已完成頁與手機回答頁 — Summary Only

已完成頁：`ThreadTable` 的 `summary` 在「N 張主單 · N 張子單」前面加 `th.entries[0].task` 的編號與標題；`entries` 為空時只留原本的字。`entries[0]` 就是最早一筆，沒有主單時也成立（`threads.ts` 已排好順序，實作站要確認這一點）。

手機回答頁：`MobileAnswer` 在 `waiting` 為 false 時只畫「這筆現在不在等回答」，不畫改判那一塊。`waiting` 為 true 的畫面不動。

## 7. Data Models

不新增、不改任何型別。

## 8. System Flows

不變。每一個改動都在畫出來的那一刻，不碰請求流程。

## 9. Testing Strategy

| 改動 | 測試 |
|---|---|
| 圖示 SVG | `state.test.tsx`：三種狀態都畫出 `svg`，不含 `👤`、`🕒`、`▶` 字元，`aria-label` 在 |
| 先後圖 | `BlockedGraph.test.tsx`：9 個框時不出現「放不下」字樣，外框可捲動 |
| Markdown | `DecidePage.test.tsx`：風險說明的 `## ` 變成標題元素；`SpecPage`：預設顯示排版，點編輯出現 `textarea`，內容不變 |
| 已完成頁 | `history.test.tsx`：收起來的列含主單編號與標題 |
| 手機回答 | `MobileAnswer.test.tsx`：不在等回答時沒有改判選單 |
| 初始資料 | `seed-verify.test.mjs`：三種極端情況都在 |
| 版面本身 | 單元測試量不到。由驗證站在 seed 模式用 Playwright 在 1440、1280、1024、390 寬逐頁量子元素有沒有超出父框，並錄畫面 |

## 10. Integration & Migration Notes

順序：1、2、再 3、4、5、6（3 到 6 彼此獨立）。每一塊合併後 `factory-checks` 都過：第 1 塊只加資料與檢查，第 2 塊改元件與測試。不需要遷移。

## 11. Open Questions / Risks

| | |
|---|---|
| 現況在 1024 寬是同排還是整格換排 | 兩個都滿足 Requirement 3.1，由實作站量過取一個 |
| C14 改判要不要整個不畫 | requirements 的「要廠主回答」第 1 題。沒答之前照建議：不畫 |
| 版面沒有單元測試能量 | 靠驗證站的量測與錄影。證據缺了廠主看得出來 |
| 補初始資料會讓寫死數字的舊測試變紅 | 測試慣例已要求從 `seed/` 讀；實作站補完要跑全部測試 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| 1.1 到 1.4 | 6.3 現況 |
| 2.1 到 2.5 | 6.3 站卡片與任務列 |
| 3.1 | 6.3 現況 |
| 3.2 | 6.3 1024 寬右欄 |
| 3.3、3.4 | 6.4 右欄 |
| 4.1 到 4.3 | 6.4 先後圖 |
| 4.4 | 6.4 證據圖片 |
| 4.5 | 6.4 間距 |
| 5.1、5.4、5.5 | 6.5 風險說明 |
| 5.2、5.3 | 6.5 規格內容 |
| 6.1、6.2 | 6.6 已完成頁 |
| 6.3、6.4 | 6.6 手機回答頁 |
| 7.1 到 7.4 | 6.2 |
| 8.1 | 6.3、6.4、6.5、6.6 與驗證站量測 |
| 8.2、8.3 | 6.1 |
