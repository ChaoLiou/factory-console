// 時間一律顯示絕對時間（UTC），不顯示「幾分鐘前」，讓兩次錄影畫面一致。
export function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}
