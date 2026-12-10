# 實作任務 — pipeline-map-mobile-empty

- [x] 1. 手機空帶排法
- [x] 1.1 加 519px 以下的空帶規則
  - 在 `src/web/styles.css` 的 `.map-box[data-resting]` 之後加 `@media (max-width: 519px)`
  - 區塊內 `.map-grid[data-band-empty]` 設兩欄 `repeat(2, minmax(0, 1fr))`
  - 區塊內 `.map-grid[data-band-empty] .map-box[data-resting]` 設 `grid-column: auto` 與 `overflow-wrap: anywhere`
  - 可觀察完成狀態：CSS 檔裡 `max-width: 519px` 區塊含上述兩條規則；區塊外的八欄規則與 `data-resting` 的 `grid-column: var(--col) / span var(--span)` 一字未動
  - _Requirements: 1.1, 1.3, 2.1, 2.2, 2.3_
  - _Boundary: 手機空帶排法_
- [x] 1.2 加字串斷言
  - 在 `src/web/map/mapLayoutStyles.test.ts` 驗 1.1 的三件事：兩欄、`grid-column: auto`、八欄規則不在 media 區塊裡
  - 可觀察完成狀態：`npm test` 通過；把 media 區塊裡的 `repeat(2` 改掉，該測試會紅
  - _Requirements: 1.1, 2.1, 2.2_
  - _Boundary: 手機空帶排法_
- 驗證站證據：用 `?seed-board=empty` 在寬 360、390、430 錄產線圖，16 框的框名都完整、無水平捲動；寬 520 以上仍是八欄；`?seed-board=bottom-empty` 的有任務帶不變
  - _Requirements: 1.2, 1.3, 2.1, 2.2_
  - _Boundary: 手機空帶排法_
