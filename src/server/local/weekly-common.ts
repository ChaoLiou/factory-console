import { WINDOW_BUCKET_MS, WINDOW_DAYS } from "../../shared/weekly-rules.ts";

// 每週結論三題共用的小工具。純函式。窗口規則見 specs/weekly-conclusion/design.md 6.2。

export const DAY_MS = 86_400_000;

export interface WeeklyWindow {
  prevFrom: number;
  from: number;
  to: number;
}

// to 是 now 往前取到 WINDOW_BUCKET_MS 的整數倍。窗口左閉右開。
export function windowOf(nowMs: number): WeeklyWindow {
  const to = Math.floor(nowMs / WINDOW_BUCKET_MS) * WINDOW_BUCKET_MS;
  const week = WINDOW_DAYS * DAY_MS;
  return { prevFrom: to - 2 * week, from: to - week, to };
}

export function inRange(at: number, from: number, to: number): boolean {
  return at >= from && at < to;
}

export function pctOf(part: number, whole: number): number {
  return Math.round((part / whole) * 100);
}

export function iso(ms: number): string {
  return new Date(ms).toISOString();
}

export function fmtTokens(n: number): string {
  return n >= 10_000 ? `${Math.round(n / 10_000)} 萬` : `${Math.round(n)}`;
}

export function fmtDuration(ms: number): string {
  const min = ms / 60_000;
  return min >= 60 ? `${(min / 60).toFixed(1)} 小時` : `${Math.round(min)} 分`;
}
