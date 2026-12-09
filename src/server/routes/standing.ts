import type { Hono } from "hono";
import type { StandingRuns } from "../../shared/model.ts";
import { readRuns } from "../local/runs.ts";
import { createTypicalCache } from "../local/typical-cache.ts";

export interface StandingRouteOptions {
  // 由 main.ts 注入。seed 模式指到 seed/，不碰工廠的 .factory/。沒給就讀不到。
  dirs?: { runningFile: string; traceDir: string };
}

// 只有 GET，沒有參數：query 字串一律忽略。只讀派工記的 dispatch-running.json、動作紀錄的檔案，不寫入。
// 這條路由只回中位數；乘倍數在前端。
export function registerStandingRoutes(app: Hono, opts: StandingRouteOptions): void {
  // 每個目錄一個快取實例。dispatch-running.json 不進快取，每個請求重讀。
  const cache = opts.dirs ? createTypicalCache(opts.dirs.traceDir) : null;
  app.get("/api/standing/runs", (c) => {
    c.header("Cache-Control", "no-store");
    const out: StandingRuns = { ok: false, runs: [], typical: {} };
    if (!opts.dirs || !cache) return c.json(out);
    const read = readRuns(opts.dirs.runningFile);
    if (!read.ok) return c.json(out);
    out.ok = true;
    out.runs = read.runs;
    out.typical = cache.get();
    return c.json(out);
  });
}
