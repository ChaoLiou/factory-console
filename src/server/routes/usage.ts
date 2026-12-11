import type { Hono } from "hono";
import type { QuotaLine, UsageResponse } from "../../shared/model.ts";
import type { Source } from "../config.ts";
import { readGraphqlFromRounds } from "../local/dispatch-rounds-tail.ts";
import { readJsonCached } from "../local/fs-cache.ts";
import { readLimitCooldown } from "../local/limit-hits.ts";
import { readRuns } from "../local/runs.ts";
import { readUsageRounds, usageOf } from "../local/usage-rounds.ts";
import type { QuotaTracker } from "../source/quota.ts";

// 用量頁要讀的檔案與目錄。由 main.ts 注入：github 模式指到 .factory/，seed 模式指到 seed/。
export interface UsageDirs {
  runningFile: string;
  outcomeFile: string;
  traceDir: string;
  configFile?: string;
  // seed 模式的額度初始值、冷卻、極端量的工人清單。github 模式不讀。
  seedUsageFile?: string;
  // github 模式的 GraphQL 額度來源：派工紀錄 .factory/dispatch-rounds.jsonl。沒給就是 none。
  roundsFile?: string;
  // seed 模式的 graphql-stale 情境讀的那一份（最後一行是 now 前 45 分鐘）。
  roundsStaleFile?: string;
}

export interface UsageRouteOptions {
  source: Source;
  now: () => string;
  // 沒給就什麼都讀不到：四塊都是 ok: false、額度 none。
  dirs?: UsageDirs;
  // 由 main.ts 在 github 模式注入。沒給額度就是 none。
  tracker?: QuotaTracker;
  // 動作紀錄讀取用的快取。測試換成數呼叫次數的那一個；沒給就用共用的。
  cache?: Parameters<typeof readUsageRounds>[1];
  // 測試用：換掉某一塊的來源，看一塊丟錯時其他塊照回。
  deps?: {
    readCooldown?: () => UsageResponse["cooldown"];
    readWorkers?: () => UsageResponse["workers"]["runs"];
    readClaude?: () => UsageResponse["claude"];
  };
}

// 預覽情境，只有 seed 模式讀。其餘的值丟掉。
export const SEED_USAGE_VALUES = [
  "cooldown",
  "no-workers",
  "many-workers",
  "quota-low",
  "quota-out",
  "fail-workers",
  "fail-cooldown",
  "fail-quota",
  "fail-claude",
  "graphql-stale",
  "graphql-no-file",
  "graphql-unreadable",
] as const;
type SeedValue = (typeof SEED_USAGE_VALUES)[number];

const QUOTA_LOW_REMAINING = 312;

function scenarios(raw: string | undefined): Set<SeedValue> {
  const out = new Set<SeedValue>();
  for (const part of (raw ?? "").split(",")) {
    const v = part.trim();
    if ((SEED_USAGE_VALUES as readonly string[]).includes(v)) out.add(v as SeedValue);
  }
  return out;
}

function readOptionalJson(path: string | undefined): unknown {
  if (path === undefined) return null;
  try {
    return readJsonCached(path);
  } catch {
    return null;
  }
}

function posNum(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : undefined;
}

function readConfig(path: string | undefined): { parallel: number | null; cooldownMinutes: number | undefined } {
  const d = (readOptionalJson(path) as { dispatch?: { parallel?: unknown; limit_cooldown_minutes?: unknown } } | null)
    ?.dispatch;
  const parallel = d?.parallel;
  return {
    parallel: typeof parallel === "number" && Number.isSafeInteger(parallel) && parallel >= 1 ? parallel : null,
    cooldownMinutes: posNum(d?.limit_cooldown_minutes),
  };
}

interface SeedUsage {
  quota: { rest?: SeedLine; graphql?: SeedLine };
  cooldownHitMinutesAgo: number | undefined;
  manyWorkers: UsageResponse["workers"]["runs"];
}
interface SeedLine {
  remaining: number;
  limit: number;
  reset_in_min: number;
}

function seedLine(v: unknown): SeedLine | undefined {
  if (typeof v !== "object" || v === null) return undefined;
  const { remaining, limit, reset_in_min } = v as Record<string, unknown>;
  const r = posNum(remaining);
  const l = posNum(limit);
  const m = posNum(reset_in_min);
  return r === undefined || l === undefined || m === undefined ? undefined : { remaining: r, limit: l, reset_in_min: m };
}

function readSeedUsage(path: string | undefined): SeedUsage {
  const raw = readOptionalJson(path);
  const o = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const q = typeof o.quota === "object" && o.quota !== null ? (o.quota as Record<string, unknown>) : {};
  const rest = seedLine(q.rest);
  const graphql = seedLine(q.graphql);
  const many: SeedUsage["manyWorkers"] = [];
  if (Array.isArray(o.many_workers)) {
    for (const w of o.many_workers) {
      if (typeof w !== "object" || w === null) continue;
      const { task, station, started_at } = w as Record<string, unknown>;
      const at = typeof started_at === "string" ? Date.parse(started_at) : Number.NaN;
      if (typeof task !== "number" || !Number.isSafeInteger(task) || typeof station !== "string" || Number.isNaN(at)) {
        continue;
      }
      many.push({ task, station: station as UsageResponse["workers"]["runs"][number]["station"], started_at: new Date(at).toISOString() });
    }
  }
  return {
    quota: { ...(rest ? { rest } : {}), ...(graphql ? { graphql } : {}) },
    cooldownHitMinutesAgo: posNum(o.cooldown_hit_minutes_ago),
    manyWorkers: many,
  };
}

const NONE: QuotaLine = { state: "none" };
const FAILED: QuotaLine = { state: "failed" };

function seedQuotaLine(l: SeedLine | undefined, nowMs: number, remaining?: number): QuotaLine {
  if (!l) return NONE;
  return {
    state: "ok",
    remaining: remaining ?? l.remaining,
    limit: l.limit,
    reset_at: new Date(nowMs + l.reset_in_min * 60_000).toISOString(),
  };
}

// 只有 GET，沒有參數（seed 模式除外）。只讀記憶體與本機檔案，沒有任何路徑會打 GitHub。
// 回應只有數字與時間，沒有路徑與標頭原文。每一塊自己 try／catch。
export function registerUsageRoutes(app: Hono, opts: UsageRouteOptions): void {
  app.get("/api/usage", (c) => {
    c.header("Cache-Control", "no-store");
    const seed = opts.source === "seed";
    const want = seed ? scenarios(c.req.query("seed-usage")) : new Set<SeedValue>();
    const parsed = Date.parse(opts.now());
    const nowMs = Number.isNaN(parsed) ? Date.now() : parsed;
    const dirs = opts.dirs;
    const config = readConfig(dirs?.configFile);
    const seedUsage = seed ? readSeedUsage(dirs?.seedUsageFile) : undefined;

    const cooldown = (): UsageResponse["cooldown"] => {
      if (want.has("fail-cooldown")) return { ok: false, minutes_left: 0 };
      if (opts.deps?.readCooldown) return opts.deps.readCooldown();
      if (want.has("cooldown") && seedUsage?.cooldownHitMinutesAgo !== undefined) {
        const left = (config.cooldownMinutes ?? 15) - seedUsage.cooldownHitMinutesAgo;
        return { ok: true, minutes_left: Math.max(0, Math.ceil(left)) };
      }
      if (!dirs) return { ok: false, minutes_left: 0 };
      return readLimitCooldown(dirs.outcomeFile, config.cooldownMinutes, nowMs);
    };

    const workers = (): UsageResponse["workers"] => {
      if (want.has("fail-workers")) return { ok: false, runs: [], limit: config.parallel };
      if (want.has("no-workers")) return { ok: true, runs: [], limit: config.parallel };
      if (want.has("many-workers") && seedUsage) return { ok: true, runs: seedUsage.manyWorkers, limit: config.parallel };
      if (opts.deps?.readWorkers) return { ok: true, runs: opts.deps.readWorkers(), limit: config.parallel };
      if (!dirs) return { ok: false, runs: [], limit: config.parallel };
      const read = readRuns(dirs.runningFile);
      return { ok: read.ok, runs: read.runs, limit: config.parallel };
    };

    // seed 模式的 GraphQL：給了紀錄檔就走同一支讀取；沒給（舊的呼叫端）照舊讀 usage.json。
    const seedGraphql = (nowMs: number): QuotaLine => {
      const rounds = dirs?.roundsFile;
      if (rounds === undefined) return seedQuotaLine(seedUsage?.quota.graphql, nowMs);
      if (want.has("graphql-unreadable")) return FAILED;
      if (want.has("graphql-no-file")) return readGraphqlFromRounds(`${rounds}.absent`, nowMs);
      if (want.has("graphql-stale") && dirs?.roundsStaleFile !== undefined) {
        return readGraphqlFromRounds(dirs.roundsStaleFile, nowMs);
      }
      return readGraphqlFromRounds(rounds, nowMs);
    };

    const quota = (): UsageResponse["quota"] => {
      if (want.has("fail-quota")) return { rest: FAILED, graphql: FAILED };
      if (seedUsage) {
        const low = want.has("quota-out") ? 0 : want.has("quota-low") ? QUOTA_LOW_REMAINING : undefined;
        return {
          rest: seedQuotaLine(seedUsage.quota.rest, nowMs, low),
          graphql: guarded(() => seedGraphql(nowMs), FAILED),
        };
      }
      // github 模式：REST 來自追蹤器，GraphQL 來自派工紀錄的最後一行。兩條各自 try／catch。
      const tracker = opts.tracker;
      const roundsFile = dirs?.roundsFile;
      const restOf = (): QuotaLine => (tracker ? tracker.snapshot().rest : NONE);
      // 沒有紀錄檔的來源（沒有 dirs 的呼叫端）：追蹤器丟錯照舊讓整塊 failed。
      if (roundsFile === undefined) return { rest: restOf(), graphql: NONE };
      return {
        rest: guarded(restOf, FAILED),
        graphql: guarded(() => readGraphqlFromRounds(roundsFile, nowMs), FAILED),
      };
    };

    const claude = (): UsageResponse["claude"] => {
      if (want.has("fail-claude")) return { ok: false, today: { cost: 0, tokens: 0 }, avg7: null };
      if (opts.deps?.readClaude) return opts.deps.readClaude();
      if (!dirs) return { ok: false, today: { cost: 0, tokens: 0 }, avg7: null };
      const read = readUsageRounds(dirs.traceDir, opts.cache);
      if (!read.ok) return { ok: false, today: { cost: 0, tokens: 0 }, avg7: null };
      return { ok: true, ...usageOf(read.rounds, nowMs) };
    };

    const body: UsageResponse = {
      cooldown: guarded(cooldown, { ok: false, minutes_left: 0 }),
      workers: guarded(workers, { ok: false, runs: [], limit: config.parallel }),
      quota: guarded(quota, { rest: FAILED, graphql: FAILED }),
      claude: guarded(claude, { ok: false, today: { cost: 0, tokens: 0 }, avg7: null }),
    };
    return c.json(body);
  });
}

function guarded<T>(read: () => T, failed: T): T {
  try {
    return read();
  } catch {
    return failed;
  }
}
