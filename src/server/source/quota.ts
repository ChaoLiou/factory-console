import type { Quota, QuotaLine } from "../../shared/model.ts";
import type { OctokitLike } from "./github.ts";

import { LOW_QUOTA } from "../../shared/rate.ts";

export { LOW_QUOTA };

export interface QuotaTracker {
  observe(headers: Record<string, unknown> | undefined): void;
  current(): Quota | null;
  // 只讀記憶體，不打 GitHub。
  snapshot(): { rest: QuotaLine; graphql: QuotaLine };
}

interface Line {
  remaining: number;
  limit: number;
  resetSec: number;
}

// 只認 x-ratelimit-remaining 與 x-ratelimit-reset。缺一個、不是數字就當沒看到。
function num(v: unknown): number | undefined {
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

// 只在記憶體。最後一次有標頭的回應為準。「現在」只在 current() 被叫時取，沒有計時器。
export function createQuotaTracker(now: () => number): QuotaTracker {
  let last: { remaining: number; resetSec: number } | undefined;
  let rest: Line | undefined;
  let graphql: Line | undefined;

  function lineOf(l: Line | undefined): QuotaLine {
    if (!l) return { state: "none" };
    // 重置時間過了，額度已經恢復，不顯示過期的數字。
    if (now() >= l.resetSec * 1000) return { state: "none" };
    return { state: "ok", remaining: l.remaining, limit: l.limit, reset_at: new Date(l.resetSec * 1000).toISOString() };
  }

  return {
    observe(headers) {
      if (!headers) return;
      const remaining = num(headers["x-ratelimit-remaining"]);
      const resetSec = num(headers["x-ratelimit-reset"]);
      if (remaining === undefined || resetSec === undefined) return;
      last = { remaining, resetSec };
      const limit = num(headers["x-ratelimit-limit"]);
      if (limit === undefined) return;
      const resource = headers["x-ratelimit-resource"];
      const line = { remaining, limit, resetSec };
      if (resource === undefined || resource === "core") rest = line;
      else if (resource === "graphql") graphql = line;
    },
    snapshot() {
      return { rest: lineOf(rest), graphql: lineOf(graphql) };
    },
    current() {
      if (!last) return null;
      if (last.remaining >= LOW_QUOTA) return null;
      const reset_at = new Date(last.resetSec * 1000).toISOString();
      if (last.remaining <= 0) {
        // 重置時間過了，額度已經恢復，不等下一次請求。
        if (now() >= last.resetSec * 1000) return null;
        return { state: "out", remaining: 0, reset_at };
      }
      return { state: "low", remaining: last.remaining, reset_at };
    },
  };
}

// 包在 Octokit 外面、請求層裡面，所以 304（Octokit 丟的錯）也記得到。
// 成功讀 res.headers，丟出來的錯誤讀 error.response.headers。回應與錯誤都原樣交出去。
export function createQuotaOctokit(inner: OctokitLike, tracker: QuotaTracker): OctokitLike {
  return {
    async request(route, params) {
      try {
        const res = await inner.request(route, params);
        tracker.observe((res as { headers?: Record<string, unknown> }).headers);
        return res;
      } catch (e) {
        if (typeof e === "object" && e !== null) {
          const headers = (e as { response?: { headers?: Record<string, unknown> } }).response?.headers;
          tracker.observe(headers);
        }
        throw e;
      }
    },
  };
}
