import { existsSync } from "node:fs";
import { readJsonCached } from "./fs-cache.ts";

// 照 dispatch.py 的 limit_cooldown()：「冷卻中」就是派工自己的判斷。
// 掃 dispatch-outcome.json 所有物件值（監控站與外迴圈的鍵也會記 limit），不只數字鍵。
export const DEFAULT_COOLDOWN_MINUTES = 15;

export interface LimitCooldown {
  ok: boolean;
  minutes_left: number;
}

const AT_FORMAT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

function atMs(v: unknown): number | null {
  if (typeof v !== "string" || !AT_FORMAT.test(v)) return null;
  const ms = Date.parse(v);
  return Number.isNaN(ms) ? null : ms;
}

// 檔案不在是「沒撞過」（ok: true、0）；壞掉是 ok: false，不當成沒冷卻。每一次呼叫重讀。
export function readLimitCooldown(
  outcomePath: string,
  cooldownMinutes: number | undefined,
  nowMs: number,
): LimitCooldown {
  if (!existsSync(outcomePath)) return { ok: true, minutes_left: 0 };
  let data: unknown;
  try {
    data = readJsonCached(outcomePath);
  } catch {
    return { ok: false, minutes_left: 0 };
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return { ok: false, minutes_left: 0 };

  let last: number | null = null;
  for (const value of Object.values(data)) {
    if (typeof value !== "object" || value === null) continue;
    const { result, at } = value as { result?: unknown; at?: unknown };
    if (result !== "limit") continue;
    const ms = atMs(at);
    if (ms !== null && (last === null || ms > last)) last = ms;
  }
  if (last === null) return { ok: true, minutes_left: 0 };

  const minutes = cooldownMinutes ?? DEFAULT_COOLDOWN_MINUTES;
  const left = minutes - (nowMs - last) / 60_000;
  return { ok: true, minutes_left: Math.max(0, Math.ceil(left)) };
}
