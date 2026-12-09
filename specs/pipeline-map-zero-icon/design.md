# 設計文件 — pipeline-map-zero-icon

## 1. Overview

產線圖上零筆的框有兩種樣子：有任務的帶裡的 40px 直欄（`data-empty`，#334），與整條帶都空的八欄框（`data-resting`，#367）。兩種現在都只有框名與 `0`，沒有 icon。這一筆讓兩種都畫出 icon、不畫 `0`，並把區塊說明改成與畫面一致。

只改前端的圖與一段說明文字。不改資料模型、不改 server、不改預覽情境、不改寬度規則。畫面依據是 requirements 的「畫面」那一節與 `ui/zero-icon.html`。

## 2. Goals / Non-Goals

| 做 | 不做 |
|---|---|
| 零筆的框兩種樣子都顯示 `BoxIcon` 的 icon | 換 icon、換框的寬度、換八欄的欄位 |
| 零筆的框不顯示 `0` | 有任務的框、卡片、圖例、展開鈕、「＋N 筆」 |
| 讀螢幕的人仍聽到「<框名>：0 筆」 | 手機版產線圖、圖下面的清單（#334 已決定、這一筆只改圖） |
| 區塊說明寫明零筆的框不顯示數字 | 新增預覽情境（#367 已登記兩條） |

## 3. Boundary Commitments

| # | Boundary | 內容 | 能不能獨立合併 |
|---|---|---|---|
| 1 | 零筆框的 icon | `BoxView` 兩個零筆分支畫 icon、不畫 `0`；CSS 排版；測試 | 能。 |
| 2 | 區塊說明 | `CONTEXT.md`「產線圖」那一節的「名詞與筆數」改一條 | 能，跟 1 沒有先後。兩塊都小，列成同一筆功能的兩塊是因為改的檔案與驗證方式不同 |

## 4. Architecture

```mermaid
flowchart LR
  A[PipelineMap] --> B[BoxView]
  B --> C[零筆直欄 data-empty]
  B --> D[零筆八欄 data-resting]
  B --> E[有任務的框]
  C --> F[BoxIcon]
  D --> F
  E --> F
  G[CONTEXT.md] --> H[區塊說明 Heading help]
```

| 節點 | 說明 |
|---|---|
| BoxView | 既有。兩個零筆分支各多畫一個 icon，少畫一個筆數 |
| BoxIcon | 既有，#368 已定的對應。有任務的框已經在用，這一筆讓零筆的框也用 |
| CONTEXT.md | 既有。`Heading` 的 `help="產線圖"` 讀這一節 |

沒有新的狀態、沒有新的元件。

## 5. File Structure Plan

| 檔案 | 動作 | 屬於 |
|---|---|---|
| `src/web/map/PipelineMap.tsx` | 改。兩個零筆分支：加 `box-icon`、拿掉 `box-count` | 1 |
| `src/web/styles.css` | 改。零筆直欄的框頭改直排；零筆八欄的框頭橫排 | 1 |
| `src/web/map/mapLayoutStyles.test.ts` | 改。新規則的字串斷言 | 1 |
| `src/web/Home.test.tsx` | 改。只動會因為少了 `0` 而紅的斷言，並加 icon 的斷言 | 1 |
| `CONTEXT.md` | 改。「產線圖」→「名詞與筆數」第二條 | 2 |

不動：`layout.ts`、`MapCard.tsx`、`MapLegend.tsx`、`src/shared/`、`src/server/`、`.factory/contract.json`、「工廠運作」那一節。

## 6. Components & Interfaces

### 6.1 零筆框的 icon（Full Block，Boundary 1）

兩個零筆分支共用同一個規則：框頭按鈕裡先是 icon、再是框名，沒有筆數。

畫面上的每一個欄位：

| 欄位 | 從哪來 |
|---|---|
| icon | `BoxIcon[cell.box]`（既有，`src/web/icons/index.ts`），用 `Icon` 包在 `span.box-icon` 裡，與有任務的框同一段寫法。`aria-hidden="true"` |
| 框名 | `cell.box`（既有，`Cell`） |
| 筆數 | 畫面上不畫。給讀螢幕的人的字是框頭按鈕的 `aria-label`：`` `${cell.box}：0 筆` ``（既有，不改） |
| 按下的行為 | `onPick(cell.box)`（既有，不改） |
| 展開鈕 | 不畫（既有，不改） |

| 情況 | 框長什麼樣 |
|---|---|
| 有任務的帶裡零筆的框（`data-empty`） | 40px 直欄，框頭直排：icon 在上、直寫框名在下。沒有 `0` |
| 整條帶都空的框（`data-resting`） | 八欄裡的框，框頭橫排：icon 在左、橫寫框名在右。沒有 `0` |
| 有任務的框 | 不動 |

邊界條件：

| 條件 | 規則 |
|---|---|
| 直欄寬度 | 仍是 40px。`width: 40px`、`padding: 8px 4px` 不改；icon 用現有的預設尺寸，裝得進 40px 扣掉 padding 與邊框之後的寬度，裝不進就縮 icon，不放寬欄 |
| 空帶的八欄 | `repeat(8, minmax(0, 1fr))` 不改。框頭 `min-width: 0`，框名過長就換行，不撐開欄 |
| 三框共用旗子 icon | 規格關卡、審查關卡、驗證關卡不改；靠框名分辨（#368 已定） |
| 異常框 | 照舊 `data-anomaly` 與虛線框，icon 沿用 `BoxIcon["異常"]` |

### 6.2 styles.css（Summary Only，Boundary 1）

`.map-box[data-empty] .box-head` 改成直排置中、不換行；`.map-box[data-resting] .box-head` 維持橫排，icon 與框名不換行拆開。`.map-box[data-empty]` 的 40px 與 `.map-grid[data-band-empty]` 的八欄不動。

### 6.3 區塊說明（Summary Only，Boundary 2）

`CONTEXT.md`「產線圖」的「名詞與筆數」第二條，現在寫「框上的數字是那一框的筆數。框內放不下的寫「＋N 筆」。」改成：有任務的框，框上的數字是那一框的筆數，放不下的寫「＋N 筆」；零筆的框不顯示數字，只顯示 icon 與框名。「這個產品」那一節是這座工廠自己的，可以改。名詞表上的詞不新增。

## 7. Data Models

沒有改。不新增型別、不改 `src/shared/model.ts`。

## 8. System Flows

| 動作 | 發生什麼 |
|---|---|
| 載入首頁 | `tasks` 到，PipelineMap 逐條帶算 `bandIsEmpty`（既有）。空帶的框走 `data-resting`，有任務的帶裡零筆的框走 `data-empty`，兩者都畫 icon |
| 任務搬進或搬出一框 | 下一次 `tasks` 更新重畫。框從零筆變有任務就換成有 icon 有筆數的完整框 |
| 按零筆的框 | `onPick`，圖下面的清單換成那一框，與現在相同 |

## 9. Testing Strategy

| 驗什麼 | 怎麼驗 |
|---|---|
| 有任務的帶裡零筆的框：有 `.box-icon`、沒有 `.box-count`、文字不含 `0`、`aria-label` 是「<框名>：0 筆」、仍是 `data-empty` | `Home.test.tsx` 元件測試 |
| 整條帶都空：每一框有 `.box-icon`、沒有 `.box-count`、文字不含 `0`、`aria-label` 仍在、仍是 `data-resting`、沒有展開鈕 | 同上 |
| 零筆框的 icon 與有任務時用的同一個：對每一框比 `BoxIcon[box]` | 元件測試 |
| 按零筆的框仍呼叫 `onPick` | 元件測試 |
| 40px 與八欄規則沒變：`.map-box[data-empty]` 仍含 `width: 40px`，`.map-grid[data-band-empty]` 仍含 `repeat(8, minmax(0, 1fr))`；新規則的字串 | `mapLayoutStyles.test.ts` |
| 區塊說明含「零筆的框不顯示」與「框上的數字是那一框的筆數」 | 讀 `CONTEXT.md` 的測試，或元件測試開問號說明 |
| 實際長相：直欄裡 icon 在上、框名在下，沒有被切；1440、1280、1024 無水平捲動 | **驗證站證據**：jsdom 沒有排版 |

## 10. Integration & Migration Notes

兩塊沒有先後，各自合併後 `npm test`、`npm run build`、`npm run seed:verify` 都要過。沒有資料遷移。預覽的兩個情境（`?seed-board=empty`、`?seed-board=bottom-empty`）與預設初始資料已在 `.factory/contract.json`，不用改。

## 11. Open Questions / Risks

沒有要廠主回答的事。

| 風險 | 緩解 |
|---|---|
| 40px 直欄裡 icon 太大，被切或把欄撐寬 | 6.1 規定不放寬欄，裝不下就縮 icon；實際看驗證站證據 |
| `Home.test.tsx` 既有斷言期待零筆框有 `0` | 只改這幾條斷言，有任務的框的斷言不放寬 |
| jsdom 沒有排版，直欄的樣子測不到 | 交給驗證站證據，CSS 用字串斷言守 |

## 12. Requirements Traceability

| 驗收條件 | 對到 |
|---|---|
| 1.1 直欄上 icon、下直寫框名 | 6.1、6.2 |
| 1.2 直欄不顯示 `0` | 6.1 |
| 1.3 直欄維持 40px | 6.1 邊界條件、6.2 |
| 1.4 同一個 icon | 6.1（`BoxIcon[cell.box]`） |
| 2.1 整條帶都空：icon 與橫寫框名 | 6.1、6.2 |
| 2.2 整條帶都空不顯示 `0` | 6.1 |
| 2.3 維持八欄欄位 | 6.1 邊界條件、6.2 |
| 2.4 三種桌面寬度無水平捲動 | 6.1 邊界條件、第 9 節驗證站證據 |
| 3.1 讀螢幕聽到「<框名>：0 筆」 | 6.1（`aria-label`） |
| 3.2 icon 對讀螢幕隱藏 | 6.1（`aria-hidden`） |
| 3.3 按下零筆框的行為 | 6.1（`onPick`）、第 8 節 |
| 3.4 零筆框不顯示展開鈕 | 6.1 |
| 4.1 說明寫明零筆不顯示數字 | 6.3 |
| 4.2 說明保留有任務的框的筆數句 | 6.3 |
| 5.1 預覽不加參數錄得到有任務的帶裡有零筆框 | 第 10 節（預設初始資料，不改） |
| 5.2 預覽錄得到整條帶都空 | 第 10 節（`contract.json` 既有兩條，不改） |

塊對得到驗收條件：6.1 到 6.3 每一塊都出現在上表。
