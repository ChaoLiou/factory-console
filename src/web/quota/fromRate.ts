import type { Quota } from "../../shared/model.ts";
import { LOW_QUOTA, type RateInfo } from "../../shared/rate.ts";

// 輪詢帶回來的額度轉成橫幅吃的 Quota。判斷與 /api/quota 同一套：
// 剩 500 以上不顯示；剩 0 而且重置時間還沒到是 out；其他是 low。
export function quotaFromRate(rate: RateInfo | null, nowMs: number): Quota | null {
  if (rate === null) return null;
  if (rate.remaining >= LOW_QUOTA) return null;
  const resetMs = Date.parse(rate.reset);
  if (!Number.isFinite(resetMs)) return null;
  if (rate.remaining <= 0) {
    if (nowMs >= resetMs) return null;
    return { state: "out", remaining: 0, reset_at: rate.reset };
  }
  return { state: "low", remaining: rate.remaining, reset_at: rate.reset };
}
