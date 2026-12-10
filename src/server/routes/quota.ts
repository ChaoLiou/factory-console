import type { Hono } from "hono";
import type { Quota, QuotaResponse } from "../../shared/model.ts";
import type { Source } from "../config.ts";
import type { QuotaTracker } from "../source/quota.ts";

export const SEED_QUOTA_MINUTES = 38;

export interface QuotaRouteOptions {
  source: Source;
  // 由 main.ts 在 github 模式注入。沒給就沒有額度資訊。
  tracker?: QuotaTracker;
  now: () => string;
}

// 預覽情境 ?seed-quota=low|out。只有 seed 模式才讀，github 模式連看都不看（與 seed-fail 一致）。
function seeded(value: string | undefined, now: string): Quota | null {
  const reset_at = new Date(Date.parse(now) + SEED_QUOTA_MINUTES * 60_000).toISOString();
  if (value === "low") return { state: "low", remaining: 312, reset_at };
  if (value === "out") return { state: "out", remaining: 0, reset_at };
  return null;
}

// 只讀記憶體，不打 GitHub，額度用完時照樣回得出來。沒有任何路徑會呼叫 octokit。
export function registerQuotaRoutes(app: Hono, opts: QuotaRouteOptions): void {
  app.get("/api/quota", (c) => {
    c.header("Cache-Control", "no-store");
    const quota =
      opts.source === "seed" ? seeded(c.req.query("seed-quota"), opts.now()) : (opts.tracker?.current() ?? null);
    const body: QuotaResponse = { quota };
    return c.json(body);
  });
}
