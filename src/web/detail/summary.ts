import type { LabelEvent, Station, StationView } from "../../shared/model.ts";

export interface TraceTotals {
  rounds: number;
  tokens: number | null;
  tokens_missing: number;
  duration_ms: number | null;
  duration_missing: number;
}

export interface TimelineRow {
  at: string;
  station: Station;
  actor: string;
  action: LabelEvent["action"];
  label: string;
}

// 缺的站不加；一站都沒有值回 null，不是 0。
function addPresent(sum: number | null, v: number | null): number | null {
  return v === null ? sum : (sum ?? 0) + v;
}

// 只看有動作紀錄的站。全部沒有就回 null。
export function traceTotals(stations: readonly StationView[]): TraceTotals | null {
  let totals: TraceTotals | null = null;
  for (const s of stations) {
    if (s.trace === null) continue;
    const sum = s.trace.summary;
    const t: TraceTotals = totals ?? {
      rounds: 0,
      tokens: null,
      tokens_missing: 0,
      duration_ms: null,
      duration_missing: 0,
    };
    t.rounds += sum.rounds;
    t.tokens = addPresent(t.tokens, sum.tokens);
    t.tokens_missing += sum.tokens_missing;
    t.duration_ms = addPresent(t.duration_ms, sum.duration_ms);
    t.duration_missing += sum.duration_missing;
    totals = t;
  }
  return totals;
}

// 由舊到新。at 一樣的保持原順序（Array.prototype.sort 是穩定排序）。
export function labelTimeline(stations: readonly StationView[]): TimelineRow[] {
  const rows: TimelineRow[] = [];
  for (const s of stations) {
    for (const e of s.label_events) {
      rows.push({ at: e.at, station: s.station, actor: e.actor, action: e.action, label: e.label });
    }
  }
  return rows.sort((a, b) => (a.at === b.at ? 0 : a.at < b.at ? -1 : 1));
}

export function bodyLineCount(body: string): number {
  return body === "" ? 0 : body.split("\n").length;
}
