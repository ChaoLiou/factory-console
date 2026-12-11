import type {
  Station,
  WhereHeavyRound,
  WhereMonitor,
  WhereRange,
  WhereResponse,
  WhereStation,
  WhereTask,
  WhereTotal,
} from "../../shared/model.ts";
import { STATIONS } from "../../shared/model.ts";
import type { WhereRound } from "./where-rounds.ts";

// 用量頁第三區的統計。純函式：不讀檔、不看時鐘。規則見 specs/usage-where/design.md 6.2。

const HOUR = 3_600_000;
const TOP = 10;

export interface WhereOptions {
  range: WhereRange;
  nowMs: number;
  ratio: number;
}

type Computed = Omit<WhereResponse, "ok">;

function sumOf(values: (number | null)[]): number | null {
  let sum = 0;
  let any = false;
  for (const v of values) {
    if (v === null) continue;
    sum += v;
    any = true;
  }
  return any ? sum : null;
}

export function medianOf(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

// 特別重的輪：中位數是正數、token 是正數、token ≥ ratio × 中位數。
export function isHeavy(tokens: number, median: number | null, ratio: number): boolean {
  if (median === null || median <= 0 || tokens <= 0) return false;
  return tokens >= ratio * median;
}

// 重讀占幾成：兩個值都有而且輸入 token 大於 0 的輪才算。
function cacheable(r: WhereRound): r is WhereRound & { prompt: number; cache_read: number } {
  return r.prompt !== null && r.cache_read !== null && r.prompt > 0;
}

function pctOf(part: number, whole: number): number {
  return Math.round((part / whole) * 100);
}

function cachePct(rounds: WhereRound[]): number | null {
  let prompt = 0;
  let cache = 0;
  let any = false;
  for (const r of rounds) {
    if (!cacheable(r)) continue;
    prompt += r.prompt;
    cache += r.cache_read;
    any = true;
  }
  return any ? pctOf(cache, prompt) : null;
}

// token 由多到少，null 排最後，同數取 tie 小的在前。
function byTokensDesc(a: number | null, b: number | null, tie: number): number {
  if (a === null && b === null) return tie;
  if (a === null) return 1;
  if (b === null) return -1;
  return b - a || tie;
}

function monitorOf(rounds: readonly WhereRound[]): WhereMonitor {
  let last: WhereRound | null = null;
  for (const r of rounds) {
    if (r.skill === "fac-monitor" && (last === null || r.at > last.at)) last = r;
  }
  return last === null
    ? { state: "none" }
    : { state: "ok", at: new Date(last.at).toISOString(), result: last.result };
}

export function computeWhere(all: readonly WhereRound[], opts: WhereOptions): Computed {
  const { range, nowMs, ratio } = opts;
  const from = range === "24h" ? nowMs - 24 * HOUR : range === "7d" ? nowMs - 7 * 24 * HOUR : -Infinity;
  const rounds = all.filter((r) => r.at >= from);

  const tokenSum = sumOf(rounds.map((r) => r.tokens));
  const total: WhereTotal = {
    rounds: rounds.length,
    tokens: tokenSum,
    cost: sumOf(rounds.map((r) => r.cost)),
    tokens_missing: rounds.filter((r) => r.tokens === null).length,
    cost_missing: rounds.filter((r) => r.cost === null).length,
  };

  const stations: WhereStation[] = [];
  const medians = new Map<Station, number | null>();
  for (const station of STATIONS) {
    const mine = rounds.filter((r) => r.station === station);
    if (mine.length === 0) continue;
    const tokens = sumOf(mine.map((r) => r.tokens));
    const median = medianOf(mine.flatMap((r) => (r.tokens === null ? [] : [r.tokens])));
    medians.set(station, median);
    stations.push({
      station,
      rounds: mine.length,
      tokens,
      share_pct: tokens === null || tokenSum === null || tokenSum <= 0 ? null : pctOf(tokens, tokenSum),
      median_tokens: median,
    });
  }
  stations.sort((a, b) => byTokensDesc(a.tokens, b.tokens, STATIONS.indexOf(a.station) - STATIONS.indexOf(b.station)));

  const byTask = new Map<number, WhereRound[]>();
  for (const r of rounds) {
    if (r.task === null) continue;
    const list = byTask.get(r.task) ?? [];
    list.push(r);
    byTask.set(r.task, list);
  }
  const tasks: WhereTask[] = [...byTask.entries()]
    .map(([task, mine]) => ({
      task,
      tokens: sumOf(mine.map((r) => r.tokens)),
      cost: sumOf(mine.map((r) => r.cost)),
      rounds: mine.length,
      has_missing: mine.some((r) => r.tokens === null || r.cost === null),
      turns: sumOf(mine.map((r) => r.turns)),
      cache_pct: cachePct(mine),
    }))
    .sort((a, b) => byTokensDesc(a.tokens, b.tokens, a.task - b.task))
    .slice(0, TOP);

  const heavy: WhereHeavyRound[] = [];
  for (const r of rounds) {
    if (r.task === null || r.station === null || r.tokens === null) continue;
    const median = medians.get(r.station) ?? null;
    if (median === null || !isHeavy(r.tokens, median, ratio)) continue;
    heavy.push({
      id: r.id,
      task: r.task,
      station: r.station,
      tokens: r.tokens,
      cost: r.cost,
      ratio: r.tokens / median,
      turns: r.turns,
      cache_pct: cachePct([r]),
    });
  }
  heavy.sort((a, b) => b.tokens - a.tokens || a.task - b.task || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  return {
    range,
    ratio,
    total,
    stations,
    unknown_rounds: rounds.filter((r) => r.station === null).length,
    tasks,
    heavy: heavy.slice(0, TOP),
    monitor: monitorOf(all),
  };
}
