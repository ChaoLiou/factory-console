// 時間一律顯示絕對時間（UTC），不顯示「幾分鐘前」，讓兩次錄影畫面一致。
export function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

// 只有時與分，UTC。頂端的更新時間用：「03:20 UTC」。
export function formatClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.toISOString().slice(11, 16)} UTC`;
}
