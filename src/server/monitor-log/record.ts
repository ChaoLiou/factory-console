import { join } from "node:path";

// 日誌的一行。只有這四個欄位；沒有任何地方可以把請求內容傳進來。
export interface MonitorLogLine {
  t: string;
  path: string;
  status: number;
  kind: string;
}

export const RETENTION_DAYS = 30;
// 沒有對到路由（靜態檔、404）時的樣板。
export const OTHER_PATH = "(其他)";

export function monitorLogPath(localPath: string): string {
  return join(localPath, ".factory", "monitor", "console.jsonl");
}

const KEYS = ["kind", "path", "status", "t"];

// 讀與寫兩邊共用。合格才回那一行，不合格回 undefined。
export function checkLine(value: unknown): MonitorLogLine | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const keys = Object.keys(value).sort();
  if (keys.length !== KEYS.length || keys.some((k, i) => k !== KEYS[i])) return undefined;
  const { t, path, status, kind } = value as Record<string, unknown>;
  if (typeof t !== "string" || Number.isNaN(Date.parse(t))) return undefined;
  if (typeof path !== "string" || typeof kind !== "string") return undefined;
  if (typeof status !== "number" || !Number.isInteger(status) || status < 100 || status > 599) return undefined;
  return { t, path, status, kind };
}
