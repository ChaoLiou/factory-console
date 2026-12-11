# 實作任務 — status-card-help-focus

- [ ] 1. 說明關閉不停輪播
- [ ] 1.1 `HelpProvider.close` 送回焦點時留記號
  - 在 `src/web/help/HelpProvider.tsx` 匯出常數 `HELP_RETURN_ATTR`（值 `data-help-return`）
  - `close` 在 `t.focus()` 前 `setAttribute`、之後 `removeAttribute`，用 `try/finally`；`isConnected` 為假時不動
  - 可觀察完成狀態：關掉說明後焦點仍在開它的那顆問號；`focus()` 回傳後問號上沒有 `data-help-return`；`focus()` 丟錯時記號也不在；`HelpDialog.test.tsx` 三種關法（Escape、關閉按鈕、點視窗外面）各有一條測試通過
  - _Requirements: 1.4_
  - _Boundary: 說明關閉不停輪播_
- [ ] 1.2 `StatusCard` 的 `onFocus` 略過送回的焦點
  - 在 `src/web/standing/StatusCard.tsx` 從 `HelpProvider.tsx` import `HELP_RETURN_ATTR`，事件目標有這個屬性就不 `setFocus(true)`
  - 不動 `useCarousel`、`onBlur`、`onMouseEnter`、`onMouseLeave`
  - 可觀察完成狀態：`standing.test.tsx`（假計時器、掛 `HelpProvider`）中，點「待決定」卡的問號再用三種關法各關一次、滑鼠不在卡上，過 4 秒該卡換筆；關掉時滑鼠在卡上，過 4 秒不換筆，`mouseleave` 後再過 4 秒換筆；用 Tab 把焦點移進卡，過 4 秒不換筆；說明開著期間另一張卡照常換筆；五張卡各有「點問號、Escape、4 秒換筆」的測試；既有的焦點進入與離開測試不改期望仍通過
  - _Requirements: 1.1, 1.2, 1.3, 2.1, 2.2_
  - _Boundary: 說明關閉不停輪播_
- 驗證站證據：用預覽 seed 的「待決定」兩筆以上，照任務內文步驟（點問號、關掉說明、滑鼠移到卡外）各以 Escape、關閉按鈕、點視窗外面錄約 14 秒，「待決定」會換筆；這一條不用核取方塊，實作站不做
