import { FAIL_REPEAT_MIN, HIGH_FACTOR, HIGH_MIN_ROUNDS } from "../../shared/trace-rules.ts";
import type { RoundRead } from "./traces.ts";

// T3 才把型別搬進 model.ts。這裡先自己匯出，見 tasks.md 2.2 的偏離原計畫。

export interface RoundStat extends RoundRead {
  tokens_high: boolean;
  cost_high: boolean;
}

export interface TraceSummaryRead {
  rounds: number;
  failed_rounds: number;
  tokens: number | null;
  tokens_missing: number;
  cost: number | null;
  cost_missing: number;
  blocked: number | null;
  blocked_missing: number;
  models: string[];
}

export interface StationTraceRead {
  rounds: RoundStat[];
  summary: TraceSummaryRead;
  repeated_failure: boolean;
}

function compare(a: RoundRead, b: RoundRead): number {
  if (a.started_at !== b.started_at) return a.started_at < b.started_at ? -1 : 1;
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

// 缺的略過。一個值都沒有回 null，不是 0。
function total(values: (number | null)[]): { sum: number | null; missing: number } {
  let sum: number | null = null;
  let missing = 0;
  for (const v of values) {
    if (v === null) missing += 1;
    else sum = (sum ?? 0) + v;
  }
  return { sum, missing };
}

function median(sorted: number[]): number {
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// 每一輪是否偏高。中位數含被判斷的那一輪；缺值不進中位數也不標。
function highFlags(values: (number | null)[]): boolean[] {
  if (values.length < HIGH_MIN_ROUNDS) return values.map(() => false);
  const present = values.filter((v): v is number => v !== null).sort((a, b) => a - b);
  if (present.length === 0) return values.map(() => false);
  const threshold = median(present) * HIGH_FACTOR;
  // 中位數 0 時門檻也是 0，只有值大於 0 的輪才標（設計 11 第 3 題）。值是 0 的輪不是偏高。
  return values.map((v) => v !== null && v > 0 && v >= threshold);
}

// 純函式：不讀檔、不看時間、不改輸入。呼叫端保證至少有一輪。
export function summarize(rounds: readonly RoundRead[]): StationTraceRead {
  const sorted = [...rounds].sort(compare);
  const tokensHigh = highFlags(sorted.map((r) => r.tokens));
  const costHigh = highFlags(sorted.map((r) => r.cost));
  const stats: RoundStat[] = sorted.map((r, i) => ({
    ...r,
    tools: r.tools.map((t) => ({ ...t })),
    tokens_high: tokensHigh[i],
    cost_high: costHigh[i],
  }));

  const tokens = total(sorted.map((r) => r.tokens));
  const cost = total(sorted.map((r) => r.cost));
  const blocked = total(sorted.map((r) => r.blocked));
  const failed = sorted.filter((r) => r.result === "failure").length;
  const models: string[] = [];
  for (const r of sorted) if (r.model !== null && !models.includes(r.model)) models.push(r.model);

  return {
    rounds: stats,
    summary: {
      rounds: sorted.length,
      failed_rounds: failed,
      tokens: tokens.sum,
      tokens_missing: tokens.missing,
      cost: cost.sum,
      cost_missing: cost.missing,
      blocked: blocked.sum,
      blocked_missing: blocked.missing,
      models,
    },
    repeated_failure: failed >= FAIL_REPEAT_MIN,
  };
}
