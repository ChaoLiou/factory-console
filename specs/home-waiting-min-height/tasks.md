# 實作任務 — home-waiting-min-height

- [x] 1. 首頁兩個外框到視窗底部
- [x] 1.1 首頁高度鏈與兩個外框的樣式
  - `src/web/Shell.tsx`：路由是首頁時，`<main>` 的 class 加 `is-home`；其他路由不加
  - `src/web/Home.tsx`：根 `Stack` 加 `className="home-page"`
  - `src/web/styles.css`：`.waiting-col` 基本規則加 `1px solid var(--map-idle-border)` 邊框與 `border-radius: 10px`；`@media (min-width: 1100px)` 區塊加 `.shell-main.is-home` 直向 flex、`.home-page` 與 `.standing-grid` 吃剩下的高度、`.pipeline-map` 與 `.map-frame` 直向撐滿、`.map-foot` 的 `margin-top: auto`、`.waiting-scroll` 改 `position: static` 且不內捲。窄視窗那一段不動
  - 可觀察完成狀態：`styles.css` 的 `.waiting-col` 規則含 `border` 與 `border-radius`，並仍有 `min-width: 0`；`min-width: 1100px` 區塊裡有 `.standing-grid` 的 `flex`、`.waiting-scroll` 的 `position: static`、`.map-foot` 的 `margin-top: auto`；`max-width: 1099px` 區塊仍有 `.waiting-col` 的 `order: -1` 與 `max-height: 50vh`，且沒有上述新規則；掛首頁路由的 `Shell`，`main` 的 class 含 `is-home`，掛別的路由沒有
  - 驗證站證據：預覽首頁，1920×1080 錄 0 筆、少筆、多筆三種，兩個外框下緣齊、少筆時貼視窗底部、多筆時一起往下長；縮到小於 1100 錄一張，待決定在上面，高度同現在
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.1, 2.2, 3.1, 3.2, 3.3_
  - _Boundary: 首頁兩個外框到視窗底部_
- [x] 1.2 待決定 0 筆時寫「沒有」
  - `src/web/standing/WaitingList.tsx`：清單為空時，在標題之後渲染 `<p className="waiting-empty">沒有</p>`；有任務時不渲染
  - `src/web/standing/standing.test.tsx`：把 202 行「不畫無」那一條改成斷言 `.waiting-empty` 存在且文字是「沒有」、不含「沒有任務在等你」；把 231 行那一條改成斷言 `.waiting-col` 有邊框與圓角
  - 可觀察完成狀態：掛 `tasks={[]}` 的 `WaitingList`，`.waiting-empty` 的文字恰為「沒有」，副標仍是「0 筆」；掛有任務的 `WaitingList`，沒有 `.waiting-empty`；兩種情況都渲染 `.waiting-col`；`standing.test.tsx` 沒有任何斷言要求右欄沒有邊框或不畫空狀態
  - _Requirements: 2.3_
  - _Boundary: 首頁兩個外框到視窗底部_
