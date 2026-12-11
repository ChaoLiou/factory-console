import {
  STATIONS,
  type CompareSide,
  type HaltReason,
  type HaltSpan,
  type TimelineCompare,
  type TimelineMark,
  type TimelineRange,
  type TimelineResponse,
  type TimelineUsagePoint,
} from "../../shared/model.ts";
import { GAP_MS, HALT_REASON_TEXT } from "../../shared/timeline.ts";
import type { ConfigChange, ConfigChanges } from "./factory-changes.ts";
import type { DispatchRead, DispatchRow } from "./timeline-rounds.ts";
import { medianOf } from "./where-stats.ts";
import type { WhereRound } from "./where-rounds.ts";

// 用量頁第二區「怎麼變化」的統計。純函式：不讀檔、不看時鐘、不改輸入。
// 現在、門檻、保留天數都由呼叫端傳進來。

export interface TimelineInput {
  rounds: WhereRound[] | null; // null = 動作紀錄讀不到
  rows: DispatchRead;
  changes: ConfigChanges;
}

export interface TimelineOpts {
  range: TimelineRange;
  compare: number | null;
  nowMs: number;
  minRemaining: number;
  keepDays?: number;
}

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const MAX_POINTS = 240;
const MAX_HALT_SPANS = 300;
const MAX_HITS = 50;
const MAX_WEEKLY_AFTER_DAYS = 180;
const POLL_MS = MIN; // 派工輪詢間隔：斷開時那一段多算一個間隔
const COMPARE_MAX_MS = 7 * DAY;
const COMPARE_MIN_MS = HOUR;
const LABEL_ITEMS = 3;

const iso = (ms: number): string => new Date(ms).toISOString();

// 不用 Math.min(...xs)：展開成參數，筆數大到十幾萬會丟 RangeError。
function minBy<T>(xs: readonly T[], f: (x: T) => number): number {
  let m = Infinity;
  for (const x of xs) {
    const v = f(x);
    if (v < m) m = v;
  }
  return m;
}
function maxBy<T>(xs: readonly T[], f: (x: T) => number): number {
  let m = -Infinity;
  for (const x of xs) {
    const v = f(x);
    if (v > m) m = v;
  }
  return m;
}

// ---- 範圍 ----

function rangeFrom(range: TimelineRange, nowMs: number): number | null {
  if (range === "24h") return nowMs - DAY;
  if (range === "7d") return nowMs - 7 * DAY;
  return null;
}

function sortedRows(rows: DispatchRow[]): DispatchRow[] {
  for (let i = 1; i < rows.length; i += 1) {
    if (rows[i]!.at < rows[i - 1]!.at) return [...rows].sort((a, b) => a.at - b.at);
  }
  return rows;
}

function within<T extends { at: number }>(items: readonly T[], from: number, to: number): T[] {
  return items.filter((x) => x.at >= from && x.at <= to);
}

// ---- 長條的桶 ----

type Bucket = "hour" | "day" | "week";

function nextBoundary(ms: number, bucket: Bucket): number {
  const d = new Date(ms);
  if (bucket === "hour") return new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1).getTime();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + (bucket === "week" ? 7 : 1)).getTime();
}

function bucketStarts(from: number, to: number, bucket: Bucket): number[] {
  const starts = [from];
  let cursor = nextBoundary(from, bucket);
  while (cursor <= to) {
    starts.push(cursor);
    cursor = nextBoundary(cursor, bucket);
  }
  return starts;
}

function indexOfBucket(starts: number[], at: number): number {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid]! <= at) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function usageOf(
  rounds: WhereRound[] | null,
  range: TimelineRange,
  nowMs: number,
): TimelineResponse["usage"] {
  const bucket: Bucket = range === "24h" ? "hour" : "day";
  if (rounds === null) return { state: "failed", bucket, points: [], cost_missing: 0, tokens_missing: 0 };
  const lower = rangeFrom(range, nowMs);
  const inRange = rounds.filter((r) => r.at <= nowMs && (lower === null || r.at >= lower));
  if (inRange.length === 0) return { state: "empty", bucket, points: [], cost_missing: 0, tokens_missing: 0 };
  const from = lower ?? minBy(inRange, (r) => r.at);
  let kind: Bucket = bucket;
  if (range === "all" && nowMs - from > MAX_WEEKLY_AFTER_DAYS * DAY) kind = "week";
  const starts = bucketStarts(from, nowMs, kind);
  const cost: (number | null)[] = starts.map(() => null);
  const tokens: (number | null)[] = starts.map(() => null);
  let costMissing = 0;
  let tokensMissing = 0;
  for (const r of inRange) {
    const i = indexOfBucket(starts, r.at);
    if (r.cost === null) costMissing += 1;
    else cost[i] = (cost[i] ?? 0) + r.cost;
    if (r.tokens === null) tokensMissing += 1;
    else tokens[i] = (tokens[i] ?? 0) + r.tokens;
  }
  const points: TimelineUsagePoint[] = starts.map((s, i) => ({ at: iso(s), cost: cost[i]!, tokens: tokens[i]! }));
  return { state: "ok", bucket: kind, points, cost_missing: costMissing, tokens_missing: tokensMissing };
}

// ---- 降點 ----

interface Pt<V> {
  at: number;
  v: V;
}

// 相隔超過 GAP_MS 的兩點之間放一個 null。點數（含 null）超過 240 就把範圍切成 240 等分，
// 每份取最大值，加上該份第一點的時間；還是超過就再減半，直到放得下。
function reduce<V>(items: Pt<V>[], from: number, to: number, merge: (a: V, b: V) => V): ({ at: number; v: V } | null)[] {
  const build = (slices: number | null): ({ at: number; v: V } | null)[] => {
    const out: ({ at: number; v: V } | null)[] = [];
    if (slices === null) {
      items.forEach((p, i) => {
        if (i > 0 && p.at - items[i - 1]!.at > GAP_MS) out.push(null);
        out.push(p);
      });
      return out;
    }
    const width = (to - from) / slices;
    let cur: { idx: number; at: number; v: V } | null = null;
    let lastAt = 0;
    for (const p of items) {
      const idx = width > 0 ? Math.min(slices - 1, Math.max(0, Math.floor((p.at - from) / width))) : 0;
      if (cur !== null && cur.idx === idx) {
        cur.v = merge(cur.v, p.v);
      } else {
        if (cur !== null) out.push({ at: cur.at, v: cur.v });
        if (cur !== null && p.at - lastAt > GAP_MS) out.push(null);
        cur = { idx, at: p.at, v: p.v };
      }
      lastAt = p.at;
    }
    if (cur !== null) out.push({ at: cur.at, v: cur.v });
    return out;
  };
  let out = build(null);
  for (let s = MAX_POINTS; out.length > MAX_POINTS && s >= 1; s = Math.floor(s / 2)) out = build(s);
  return out;
}

const maxOf = (a: number, b: number): number => (a > b ? a : b);
const maxNull = (a: number | null, b: number | null): number | null =>
  a === null ? b : b === null ? a : maxOf(a, b);

// ---- 停派時段 ----

interface RawSpan {
  from: number;
  to: number;
  halt: string;
  open: boolean; // 一路到最後一行，沒有被不同的值或斷開結束
}

function haltSpansOf(rows: DispatchRow[], endMs: number): RawSpan[] {
  const spans: RawSpan[] = [];
  let cur: { from: number; halt: string } | null = null;
  let prevAt = 0;
  const close = (to: number, open: boolean): void => {
    if (cur === null) return;
    spans.push({ from: cur.from, to: Math.max(cur.from, Math.min(to, endMs)), halt: cur.halt, open });
    cur = null;
  };
  for (const r of rows) {
    if (cur !== null && r.at - prevAt > GAP_MS) close(prevAt + POLL_MS, false);
    if (cur !== null && r.halt !== cur.halt) close(r.at, false);
    if (cur === null && r.halt !== null) cur = { from: r.at, halt: r.halt };
    prevAt = r.at;
  }
  close(endMs, true);
  return spans;
}

function reasonOf(halt: string): { reason: HaltReason; raw: string | null } {
  return Object.prototype.hasOwnProperty.call(HALT_REASON_TEXT, halt)
    ? { reason: halt as HaltReason, raw: null }
    : { reason: "other", raw: halt };
}

// ---- 設定改動 ----

function labelOf(c: ConfigChange): { label: string; full: string } {
  const part = (i: ConfigChange["items"][number]): string => {
    if (i.from === null && i.to === null) return i.key;
    return `${i.key} ${i.from ?? "（無）"} → ${i.to ?? "（移除）"}`;
  };
  if (c.items.length === 0) return { label: "設定有改動", full: "設定有改動" };
  const head = c.items.slice(0, LABEL_ITEMS).map(part).join("、");
  const label = c.items.length > LABEL_ITEMS ? `${head} 等 ${c.items.length} 項` : head;
  return { label, full: c.items.map(part).join("；") };
}

// ---- 前後比較 ----

function sideOf(
  rounds: WhereRound[],
  rows: DispatchRead,
  from: number,
  to: number,
): CompareSide {
  const mine = rounds.filter((r) => r.at >= from && r.at < to);
  const perTask = new Map<number, number>();
  for (const r of mine) {
    if (r.task === null || r.tokens === null) continue;
    perTask.set(r.task, (perTask.get(r.task) ?? 0) + r.tokens);
  }
  const stations = STATIONS.map((station) => ({
    station,
    median_ms: medianOf(mine.flatMap((r) => (r.station === station && r.ms !== null ? [r.ms] : []))),
  }));
  let halt: number | null = null;
  if (rows.state === "ok") {
    const inWin = sortedRows(rows.rows).filter((r) => r.at >= from && r.at < to);
    if (inWin.length > 0) halt = haltSpansOf(inWin, to).reduce((a, s) => a + (s.to - s.from), 0);
  }
  return { from: iso(from), to: iso(to), task_tokens_median: medianOf([...perTask.values()]), stations, halt_ms: halt };
}

function compareOf(
  input: TimelineInput,
  changes: ConfigChange[],
  lower: number | null,
  opts: TimelineOpts,
): TimelineCompare {
  if (input.changes.state === "failed" || input.rounds === null) return { state: "failed" };
  const { nowMs } = opts;
  const inRange = changes.filter((c) => c.at <= nowMs && (lower === null || c.at >= lower));
  if (inRange.length === 0) return { state: "no-change" };
  const chosen = inRange.find((c) => c.at === opts.compare) ?? inRange[inRange.length - 1]!;
  const c = chosen.at;
  const next = changes.find((x) => x.at > c && x.at <= nowMs)?.at ?? nowMs;
  const prev = [...changes].reverse().find((x) => x.at < c)?.at ?? null;
  const length = Math.min(next, c + COMPARE_MAX_MS) - c;
  let lo = Math.max(c - length, prev ?? -Infinity);
  // 再與資料有的範圍取交集。
  const earliest: number[] = [];
  if (input.rounds.length > 0) earliest.push(minBy(input.rounds, (r) => r.at));
  if (input.rows.state === "ok" && input.rows.rows.length > 0) earliest.push(minBy(input.rows.rows, (r) => r.at));
  if (earliest.length > 0) lo = Math.max(lo, Math.max(...earliest));
  const final = Math.max(0, c - lo);
  if (final < COMPARE_MIN_MS) return { state: "too-short" };
  const { label, full } = labelOf(chosen);
  return {
    state: "ok",
    at: iso(c),
    label,
    full,
    before: sideOf(input.rounds, input.rows, c - final, c),
    after: sideOf(input.rounds, input.rows, c, c + final),
    shortened: final < length,
    options: inRange.map((x) => ({ at: iso(x.at), label: labelOf(x).label })),
  };
}

// ---- 全部 ----

export function computeTimeline(input: TimelineInput, opts: TimelineOpts): TimelineResponse {
  const { range, nowMs, minRemaining } = opts;
  const lower = rangeFrom(range, nowMs);
  const allRows = input.rows.state === "ok" ? sortedRows(input.rows.rows) : [];
  const rowsIn = allRows.filter((r) => r.at <= nowMs && (lower === null || r.at >= lower));
  const from = lower ?? (rowsIn.length > 0 ? rowsIn[0]!.at : nowMs);
  const dispatchBlock = (state: "ok" | "empty" | "failed"): "ok" | "empty" | "failed" => {
    if (input.rows.state === "failed") return "failed";
    if (input.rows.state === "none") return "empty";
    return state;
  };

  const sources: TimelineResponse["sources"] = {
    traces: {
      state: input.rounds === null ? "failed" : "ok",
      since: input.rounds !== null && input.rounds.length > 0 ? iso(minBy(input.rounds, (r) => r.at)) : null,
    },
    dispatch: {
      state: input.rows.state,
      since: allRows.length > 0 ? iso(allRows[0]!.at) : null,
      keep_days: opts.keepDays ?? 30,
    },
    changes: { state: input.changes.state },
  };

  // 工人數
  const stepItems: Pt<number>[] = rowsIn.flatMap((r) => (r.running === null ? [] : [{ at: r.at, v: r.running }]));
  const stepPoints = reduce(stepItems, from, nowMs, maxOf);

  // 停派
  const spans = haltSpansOf(rowsIn, nowMs);
  let kept = spans;
  let truncated = false;
  if (spans.length > MAX_HALT_SPANS) {
    truncated = true;
    kept = [...spans]
      .sort((a, b) => b.to - b.from - (a.to - a.from) || a.from - b.from)
      .slice(0, MAX_HALT_SPANS)
      .sort((a, b) => a.from - b.from);
  }
  const halts: HaltSpan[] = kept.map((s) => ({ from: iso(s.from), to: iso(s.to), ...reasonOf(s.halt) }));

  // 已使用量
  const usedRows = rowsIn.filter((r) => r.used !== null);
  const limit = [...rowsIn].reverse().find((r) => r.limit !== null)?.limit ?? null;
  const threshold = limit === null ? null : limit - minRemaining;
  let overCount: number | null = null;
  if (threshold !== null) {
    overCount = 0;
    let over = false;
    for (const r of usedRows) {
      const now = r.used! > threshold;
      if (now && !over) overCount += 1;
      over = now;
    }
  }
  const quotaPoints = reduce(usedRows.map((r) => ({ at: r.at, v: r.used! })), from, nowMs, maxOf);

  // 機器
  const machineItems: Pt<{ cpu: number | null; mem: number | null }>[] = rowsIn.flatMap((r) =>
    r.cpu === null && r.mem === null ? [] : [{ at: r.at, v: { cpu: r.cpu, mem: r.mem } }],
  );
  const machinePoints = reduce(machineItems, from, nowMs, (a, b) => ({ cpu: maxNull(a.cpu, b.cpu), mem: maxNull(a.mem, b.mem) }));

  // 5 小時上限
  const usageSpans = spans.filter((s) => s.halt === "usage-limit");
  const first = rowsIn[0];
  const before = lower === null ? undefined : [...allRows].reverse().find((r) => r.at < lower);
  const hits = usageSpans.map((s) => {
    const carried =
      lower !== null &&
      first !== undefined &&
      s.from === first.at &&
      before !== undefined &&
      before.halt === "usage-limit" &&
      first.at - before.at <= GAP_MS;
    return { from: carried ? lower : s.from, ms: s.to - (carried ? lower : s.from), before_range: carried, ongoing: s.open };
  });

  // 設定改動
  const changeList = input.changes.state === "ok" ? [...input.changes.changes].sort((a, b) => a.at - b.at) : [];
  const marks: TimelineMark[] = changeList
    .filter((c) => c.at <= nowMs && (lower === null || c.at >= lower))
    .slice(-100)
    .map((c) => ({ at: iso(c.at), ...labelOf(c), fallback_title: c.items.length === 0 ? c.title : null }));

  return {
    range,
    now: iso(nowMs),
    sources,
    usage: usageOf(input.rounds, range, nowMs),
    workers: {
      state: dispatchBlock(stepPoints.length > 0 ? "ok" : "empty"),
      points: stepPoints.map((p) => (p === null ? null : { at: iso(p.at), running: p.v })),
      halts: input.rows.state === "ok" ? halts : [],
      halt_truncated: truncated,
    },
    quota: {
      state: dispatchBlock(quotaPoints.length > 0 ? "ok" : "empty"),
      points: quotaPoints.map((p) => (p === null ? null : { at: iso(p.at), used: p.v })),
      limit,
      threshold,
      max_used: usedRows.length > 0 ? maxBy(usedRows, (r) => r.used!) : null,
      over_count: overCount,
    },
    machine: {
      state: dispatchBlock(machinePoints.length > 0 ? "ok" : "empty"),
      points: machinePoints.map((p) => (p === null ? null : { at: iso(p.at), cpu: p.v.cpu, mem: p.v.mem })),
    },
    limit_hits: {
      state: dispatchBlock(rowsIn.length > 0 ? "ok" : "empty"),
      count: hits.length,
      total_ms: hits.reduce((a, h) => a + h.ms, 0),
      hits: hits.slice(-MAX_HITS).map((h) => ({ ...h, from: iso(h.from) })),
    },
    changes: { state: input.changes.state, marks },
    compare: compareOf(input, changeList, lower, opts),
  };
}
