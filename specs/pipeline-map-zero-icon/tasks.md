# 實作任務 — pipeline-map-zero-icon

- [x] 1. 零筆框的 icon
- [x] 1.1 兩個零筆分支畫 icon、不畫 0
  - `src/web/map/PipelineMap.tsx` 的 `BoxView`：`resting` 與 `tasks.length === 0` 兩個分支，框頭按鈕裡先放 `span.box-icon`（`aria-hidden="true"`，內容是 `<Icon of={BoxIcon[cell.box]} />`，與有任務的框同一段寫法），再放 `span.box-name`，拿掉 `span.box-count`。`aria-label`、`onPick`、`data-empty`、`data-resting`、不畫展開鈕都不動
  - `src/web/styles.css`：`.map-box[data-empty] .box-head` 直排置中、不換行；`.map-box[data-resting] .box-head` 橫排、icon 與框名不拆開。`.map-box[data-empty]` 的 `width: 40px` 與 `.map-grid[data-band-empty]` 的 `repeat(8, minmax(0, 1fr))` 不動
  - 更新 `Home.test.tsx` 與 `mapLayoutStyles.test.ts`：只動會因為零筆框少了 `0` 而紅的斷言，並加 icon 的斷言。有任務的框的既有斷言不放寬
  - 可觀察完成狀態：元件測試看得到：有任務的帶裡零筆的框，有 `.box-icon`、沒有 `.box-count`、文字不含 `0`、`aria-label` 是「<框名>：0 筆」、仍是 `data-empty`；整條帶都空時，每一框有 `.box-icon`、沒有 `.box-count`、文字不含 `0`、`aria-label` 是「<框名>：0 筆」、仍是 `data-resting`、找不到展開鈕；對每一框，零筆時的 icon 與有任務時是同一個 `BoxIcon[box]`；按零筆的框仍呼叫 `onPick`；沒有任何一筆的帶（空帶）與有任務的帶各至少驗一次。`mapLayoutStyles.test.ts` 看得到 `.map-box[data-empty]` 仍含 `width: 40px`、`.map-grid[data-band-empty]` 仍含 `repeat(8, minmax(0, 1fr))`，以及新加的框頭直排規則。`npm test`、`npm run build`、`npm run seed:verify` 通過
  - 驗證站證據：預覽不加參數的首頁截圖，有任務的帶裡零筆的 40px 直欄，icon 在上、直寫框名在下、沒有 `0`、icon 沒被切、欄沒變寬；預覽加 `?seed-board=empty` 的截圖，三條帶每一框 icon 加橫寫框名、沒有 `0`；1440、1280、1024 寬都沒有水平捲動
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 2.1, 2.2, 2.3, 2.4, 3.1, 3.2, 3.3, 3.4, 5.1, 5.2_
  - _Boundary: 零筆框的 icon_

- [x] 2. 區塊說明
- [x] 2.1 「產線圖」說明與畫面一致
  - `CONTEXT.md`「這個產品」→「產線圖」→「名詞與筆數」的第二條，改成：有任務的框，框上的數字是那一框的筆數，框內放不下的寫「＋N 筆」；零筆的框不顯示數字，只顯示 icon 與框名。「工廠運作」那一節不動，不新增名詞
  - 可觀察完成狀態：`CONTEXT.md` 該節含「框上的數字是那一框的筆數」與「零筆的框不顯示」；「已完成 N 筆」與「點框名只會切換下面的清單」兩條原樣還在；`npm test` 通過（讀 `CONTEXT.md` 的既有測試與 `Heading` 的問號說明沒有因此變紅）
  - 驗證：沒有可操作的畫面。證據指向測試
  - _Requirements: 4.1, 4.2_
  - _Boundary: 區塊說明_
