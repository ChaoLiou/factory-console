import { realpathSync, statSync } from "node:fs";
import type { Hono } from "hono";
import type { WeeklyQuestion, WeeklyResponse } from "../../shared/model.ts";
import { HIGH_FACTOR } from "../../shared/trace-rules.ts";
import type { Source } from "../config.ts";
import { readDispatchRows } from "../local/dispatch-rounds-full.ts";
import { readFactoryCommits, type RunGit } from "../local/factory-commits.ts";
import { readLogRows } from "../local/factory-log.ts";
import { listDirCached, readJsonCached, readTextCached, type FsCache } from "../local/fs-cache.ts";
import { computeBetter } from "../local/weekly-better.ts";
import { iso, windowOf, type WeeklyWindow } from "../local/weekly-common.ts";
import { computeFocus } from "../local/weekly-focus.ts";
import { computeUpgrade } from "../local/weekly-upgrade.ts";
import { readWhereRounds } from "../local/where-rounds.ts";

// 用量頁最上面的「每週結論」。只讀本機檔案，不打 GitHub，只有 GET。
// 回應只有數字、站名、任務編號與時間，沒有任務標題、內文、路徑、動作紀錄的指令與輸出、commit 訊息。
// 規則見 specs/weekly-conclusion/design.md 6.3。

export interface WeeklyDirs {
  traceDir: string;
  configFile?: string;
  roundsFile?: string; // .factory/dispatch-rounds.jsonl
  logFile?: string; // docs/factory-log.md
  localPath?: string; // git log 要在哪個 repo 跑
  seedFile?: string; // 只有 seed 模式：seed/weekly/weekly.json
}

type WeeklyCache = Pick<FsCache, "listDirCached" | "readJsonCached" | "readTextCached">;

export interface UsageWeeklyRouteOptions {
  source: Source;
  now: () => string;
  // 沒給就什麼都讀不到：三題都是 { ok: false }。
  dirs?: WeeklyDirs;
  // 讀檔用的快取。測試換成數呼叫次數的那一個；沒給就用共用的（跟 usage-where 同一份）。
  cache?: WeeklyCache;
  // 測試用：換掉 git。
  runGit?: RunGit;
  // 測試用：換掉某一題的計算，看一題丟錯時其他題照回。
  compute?: Partial<Record<"upgrade" | "better" | "focus", () => WeeklyQuestion>>;
}

// 預覽情境，只有 seed 模式讀。其餘的值丟掉。
export const SEED_WEEKLY_VALUES = [
  "thin",
  "quiet",
  "unclear",
  "worse",
  "fail-upgrade",
  "fail-better",
  "fail-focus",
] as const;

const SHARED: WeeklyCache = { listDirCached, readJsonCached, readTextCached };

const FAIL: WeeklyQuestion = { ok: false };

function failBody(nowMs: number): WeeklyResponse {
  const w = windowOf(nowMs);
  return {
    now: iso(w.to),
    week: { from: iso(w.from), to: iso(w.to) },
    prev: { from: iso(w.prevFrom), to: iso(w.from) },
    upgrade: FAIL,
    better: FAIL,
    focus: FAIL,
  };
}

function stamp(file: string | undefined): string {
  if (file === undefined) return "-";
  try {
    const s = statSync(file);
    return `${s.size}:${s.mtimeMs}`;
  } catch {
    return "missing";
  }
}

function readMonitorOutliers(file: string | undefined, cache: WeeklyCache): { ratio: number; minRuns: number } {
  let ratio = HIGH_FACTOR;
  let minRuns = 3;
  if (file === undefined) return { ratio, minRuns };
  try {
    const o = (cache.readJsonCached(file) as { monitor?: { outliers?: { ratio_to_median?: unknown; min_runs?: unknown } } } | null)
      ?.monitor?.outliers;
    const r = o?.ratio_to_median;
    if (typeof r === "number" && Number.isFinite(r) && r > 0) ratio = r;
    const m = o?.min_runs;
    if (typeof m === "number" && Number.isInteger(m) && m > 0) minRuns = m;
  } catch {
    // 缺或壞用預設。
  }
  return { ratio, minRuns };
}

function guarded(f: () => WeeklyQuestion): WeeklyQuestion {
  try {
    return f();
  } catch {
    return FAIL;
  }
}

export function registerUsageWeeklyRoutes(app: Hono, opts: UsageWeeklyRouteOptions): void {
  const cache = opts.cache ?? SHARED;
  let last: { key: string; body: WeeklyResponse } | null = null;

  function seedBody(c: { req: { query(k: string): string | undefined } }, nowMs: number): WeeklyResponse {
    const file = opts.dirs?.seedFile;
    if (file === undefined) return failBody(nowMs);
    const want = c.req.query("seed-weekly");
    const name = (SEED_WEEKLY_VALUES as readonly string[]).includes(want ?? "") ? (want as string) : "default";
    try {
      const doc = cache.readJsonCached(file) as Record<string, WeeklyResponse> | null;
      const body = doc !== null && typeof doc === "object" && Object.hasOwn(doc, name) ? doc[name] : undefined;
      return body === undefined ? failBody(nowMs) : (body as WeeklyResponse);
    } catch {
      return failBody(nowMs);
    }
  }

  function githubBody(dirs: WeeklyDirs, nowMs: number): WeeklyResponse {
    const win = windowOf(nowMs);
    // 讀不到動作紀錄的目錄：三題都是 { ok: false }，不快取。
    let traceSig: string;
    try {
      traceSig = cache.listDirCached(realpathSync(dirs.traceDir), { suffix: ".json" }).signature;
    } catch {
      return failBody(nowMs);
    }
    const key = [
      traceSig,
      stamp(dirs.roundsFile),
      stamp(dirs.logFile),
      stamp(dirs.configFile),
      win.to,
    ].join("\0");
    if (last !== null && last.key === key) return last.body;

    const read = readWhereRounds([dirs.traceDir], cache);
    if (!read.ok) return failBody(nowMs);
    const rounds = read.rounds;
    const body = compute(dirs, rounds, win);
    last = { key, body };
    return body;
  }

  function compute(dirs: WeeklyDirs, rounds: ReturnType<typeof readWhereRounds>["rounds"], win: WeeklyWindow): WeeklyResponse {
    const o = opts.compute ?? {};
    const upgrade = guarded(
      o.upgrade ??
        (() => {
          const rows = dirs.roundsFile === undefined ? null : readDispatchRows(dirs.roundsFile, cache);
          return rows === null ? FAIL : computeUpgrade(rows, win);
        }),
    );
    const better = guarded(
      o.better ??
        (() => {
          const log = dirs.logFile === undefined ? [] : (readLogRows(dirs.logFile, cache) ?? []);
          const commits =
            dirs.localPath === undefined ? null : readFactoryCommits(dirs.localPath, win.prevFrom, win.to, opts.runGit);
          return computeBetter(rounds, log, commits, win);
        }),
    );
    const focus = guarded(
      o.focus ?? (() => computeFocus(rounds, rounds, readMonitorOutliers(dirs.configFile, cache), win)),
    );
    return {
      now: iso(win.to),
      week: { from: iso(win.from), to: iso(win.to) },
      prev: { from: iso(win.prevFrom), to: iso(win.from) },
      upgrade,
      better,
      focus,
    };
  }

  app.get("/api/usage/weekly", (c) => {
    c.header("Cache-Control", "no-store");
    const parsed = Date.parse(opts.now());
    const nowMs = Number.isNaN(parsed) ? Date.now() : parsed;
    try {
      if (!opts.dirs) return c.json(failBody(nowMs));
      return c.json(opts.source === "seed" ? seedBody(c, nowMs) : githubBody(opts.dirs, nowMs));
    } catch {
      return c.json(failBody(nowMs));
    }
  });
}
