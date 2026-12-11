export const NO_RECORD = "沒有紀錄";

export function tokensText(n: number | null): string {
  return n === null ? NO_RECORD : Math.round(n).toLocaleString("en-US");
}

export function costText(n: number | null): string {
  return n === null ? NO_RECORD : `$${n.toFixed(2)}`;
}

export function turnsText(n: number | null): string {
  return n === null ? NO_RECORD : `${n.toLocaleString("en-US")} 次`;
}

export function cachePctText(n: number | null): string {
  return n === null ? NO_RECORD : `${n}%`;
}

// 一位小數，例如「平常的 6.4 倍」。不叫「偏高」，與任務頁的標示分開。
export function multipleText(r: number): string {
  return `平常的 ${r.toFixed(1)} 倍`;
}

// 絕對時間，有日期：MM-DD HH:mm（本機時區）。壞的時間回空字串。
export function absTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number): string => String(n).padStart(2, "0");
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export const RESULT_TEXT = { success: "成功", failure: "失敗", other: "其他" } as const;
