// 鈴鐺清單按日分組。時間都由呼叫端傳進來（now 用 server 給的）；
// 只用帶參數的 new Date(iso)，不讀瀏覽器時鐘。
const pad = (n: number): string => String(n).padStart(2, "0");

// 回 YYYY-MM-DD。沒給 tz 用執行環境的本地時間。
export function dayKey(at: string, tz?: string): string {
  const d = new Date(at);
  if (tz !== undefined) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(d);
    const get = (t: string): string => parts.find((p) => p.type === t)?.value ?? "";
    return `${get("year")}-${get("month")}-${get("day")}`;
  }
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseKey(key: string): [number, number, number] {
  const [y, m, d] = key.split("-").map(Number);
  return [y ?? 0, m ?? 0, d ?? 0];
}

// 今天、昨天，或 M 月 D 日。
export function dayLabel(key: string, nowKey: string): string {
  if (key === nowKey) return "今天";
  const [ny, nm, nd] = parseKey(nowKey);
  const prev = new Date(Date.UTC(ny, nm - 1, nd - 1));
  const yesterday = `${prev.getUTCFullYear()}-${pad(prev.getUTCMonth() + 1)}-${pad(prev.getUTCDate())}`;
  if (key === yesterday) return "昨天";
  const [, m, d] = parseKey(key);
  return `${m} 月 ${d} 日`;
}
