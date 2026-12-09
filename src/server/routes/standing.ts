import type { Hono } from "hono";
import { STATIONS, type StandingRuns } from "../../shared/model.ts";
import { readRuns } from "../local/runs.ts";
import { typicalOf } from "../local/trace-stats.ts";
import { readTraceIndex } from "../local/traces.ts";

export interface StandingRouteOptions {
  // 由 main.ts 注入。seed 模式指到 seed/，不碰工廠的 .factory/。沒給就讀不到。
  dirs?: { runningFile: string; traceDir: string };
}

// 只有 GET，沒有參數：query 字串一律忽略。只讀派工記的 dispatch-running.json、動作紀錄的檔案，不寫入。
// 這條路由只回中位數；乘倍數在前端。
export function registerStandingRoutes(app: Hono, opts: StandingRouteOptions): void {
  app.get("/api/standing/runs", (c) => {
    c.header("Cache-Control", "no-store");
    const out: StandingRuns = { ok: false, runs: [], typical: {} };
    if (!opts.dirs) return c.json(out);
    const read = readRuns(opts.dirs.runningFile);
    if (!read.ok) return c.json(out);
    out.ok = true;
    out.runs = read.runs;
    const traces = readTraceIndex(opts.dirs.traceDir);
    for (const station of STATIONS) {
      const typical = typicalOf(traces.rounds(station).map((r) => r.duration_ms));
      if (typical !== null) out.typical[station] = typical;
    }
    return c.json(out);
  });
}
