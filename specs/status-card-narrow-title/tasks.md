# 實作任務 — status-card-narrow-title

- [x] 1. 狀態卡窄版排法
- [x] 1.1 「›」按鈕
  - `StatusCard.tsx`：`reduced` 且 `total >= 2` 時，在頁碼按鈕旁多渲染 `button.status-next`，文字「›」，`aria-label="換下一筆"`，onClick 用既有的 `next`
  - 一般設定與只有一筆時不渲染它
  - 可觀察完成狀態：`standing.test.tsx` 看得到：「減少動態效果」兩筆以上有一個名稱為「換下一筆」、文字為「›」的 button；按它之後顯示的號碼變成下一筆；一般設定與只有一筆時查不到 `.status-next`
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_
  - _Boundary: 狀態卡窄版排法_
- [x] 1.2 窄版 CSS
  - `styles.css`：`.status-card` 加 `container-type: inline-size`
  - 預設（寬）`.status-next` 為 `display: none`
  - `@container (max-width: 279px)`：`.status-pos` 為 `display: none`、`.status-next` 顯示且點擊區至少約 24px；`.status-lower` 高度改為最少 28px 可長高；`.status-item` 可換行；`.status-title` 為 `flex-basis: 100%` 排第二行，一行截斷
  - 可觀察完成狀態：`mapLayoutStyles.test.ts` 讀 `styles.css` 驗得到上列每一條，而且 `.status-card` 的 `container-type` 是 `inline-size`；寬時排法的既有規則（`.status-pill`、`.status-no` 為 `flex: none`，`.status-title` 為 `min-width: 0`）沒變
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 2.3, 3.1, 3.2, 3.3_
  - _Boundary: 狀態卡窄版排法_
- 驗證站證據：預覽裡把卡片拖到 279px 以下與 280px 以上各錄一次，一般設定與「減少動態效果」各一次。窄時標題在第二行看得到、號碼與頁碼不疊、沒有橫向捲動；「減少動態效果」窄時有「›」，按了換筆。要有一筆是很長的標題、一筆是很大的號碼、一張只有一筆的卡。
