// 「還有 N 筆」打開鈴鐺的訊號。window 上一個沒有資料的事件，Bell 聽它。
// 設計見 specs/toast-bell-style/design.md 6.3。
export const OPEN_BELL_EVENT = "console:open-bell";

export function requestOpenBell(): void {
  window.dispatchEvent(new CustomEvent(OPEN_BELL_EVENT));
}
