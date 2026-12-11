// `MM-DD HH:mm`，時區規則與 formatClock 相同（UTC）。讀不懂就原樣回。
export function versionLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().slice(5, 16).replace("T", " ");
}
