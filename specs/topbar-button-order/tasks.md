# 實作任務 — topbar-button-order

- [ ] 1. 順序
- [ ] 1.1 重排頂端右側
  - `src/web/nav/TopBar.tsx` 的 `.top-right` 內改成 Bell、ActionMenu、SettingsMenu、RepoChip 的順序，並更新檔頭註解
  - `src/web/nav/TopBar.test.tsx` 加或改順序的斷言
  - 不改 `SettingsMenu`、不改換行的樣式
  - 可觀察完成狀態：測試渲染 `TopBar`，`.top-right` 內 `data-top` 依序是 `bell`、`action`、`settings`、`repo-slot`；`info === null`（讀取中）時順序相同；`checks.json` 裡 `red_blocks_merge: true` 的檢查全過
  - _Requirements: 1.1, 1.2, 1.3, 1.4_
  - _Boundary: 順序_
  - 驗證站證據：桌面頂端右側由左到右是鈴鐺、動作、齒輪、avatar 的截圖

- [x] 2. 灰圓
- [x] 2.1 沒資料時的 avatar
  - `src/web/nav/RepoChip.tsx`：`info === null` 或 `info.repo === ""` 時畫停用的灰圓，不畫字、紅點、浮層，不綁開關事件；移除沒資料時的「？」與「還沒有資料」`aria-label`、`aria-expanded`、`aria-controls`。`NO_DATA` 照舊匯出
  - 浮層開著時 `info` 變成沒資料，內部開關狀態重設為收起
  - 加停用灰圓的樣式，用設計規範既有的灰階，不設 `width`／`height`
  - 更新 `RepoChip.test.tsx`、`Shell.test.tsx` 中對舊行為（「？」、可點、浮層寫還沒有資料）的斷言
  - 可觀察完成狀態：測試渲染 `info === null` 與 `repo === ""` 時，`.repo-chip-button` 有 `disabled`、`textContent` 為空、沒有 `.repo-chip-dot`；對它 mouseenter、focus、click 後 DOM 沒有 `.repo-popover`；有資料時縮寫、紅點、點開的浮層測試照舊通過；浮層開著時改成 `info === null` 後浮層消失，再給資料不會自動彈開；`checks.json` 裡 `red_blocks_merge: true` 的檢查全過
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_
  - _Boundary: 灰圓_
  - 驗證站證據：載入中與讀不到時全灰、沒有字、點不動的錄影；載入完成後顯示縮寫並可點開
