# 實作任務 — waiting-col-empty

- [x] 1. 右欄空狀態與框線
- [x] 1.1 沒有任務時寫「無」，並改掉舊測試
  - `src/web/standing/WaitingList.tsx`：空陣列時那一行字改成「無」。標題與副標題不動（#357 的事）
  - `src/web/standing/standing.test.tsx`：把寫舊句的斷言改成新句，不留舊句的斷言
  - 可觀察完成狀態：掛 `tasks={[]}` 時，文字含「無」、不含「沒有任務在等你」，沒有 `[data-card]`；掛有任務的資料時，沒有 `.waiting-empty`
  - _Requirements: 1.1, 1.2, 1.3_
  - _Boundary: 右欄空狀態與框線_
- [x] 1.2 右欄加框線與內距
  - `src/web/styles.css`：`.waiting-col` 加 2px 框線（用既有的 `--map-waiting-border`）與圓角；`.waiting-scroll` 加內距。不改高度、捲動、折行、窄螢幕的現有規則
  - `src/web/standing/standing.test.tsx`：加樣式斷言
  - 可觀察完成狀態：測試讀 `styles.css`，`.waiting-col` 規則含 `border`，且仍含 `min-width: 0`；`.waiting-scroll` 規則仍含 `overflow-y: auto`；`tasks={[]}` 與有任務兩種掛法都渲染出 `.waiting-col`；`@media (max-width: 1099px)` 裡 `.waiting-col` 仍有 `max-height: 50vh`
  - 驗證站證據：預覽首頁，錄「沒有任務」與「任務很多」兩種，右欄有框，框底部與左邊產線圖底部對齊；任務很多時卡片在框裡捲、框不變長
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_
  - _Boundary: 右欄空狀態與框線_
