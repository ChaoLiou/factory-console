import type { Station, WeeklyQuestion, WeeklyStep } from "../../shared/model.ts";
import { STATIONS } from "../../shared/model.ts";
import { ROUNDS_MIN } from "../../shared/weekly-rules.ts";
import { fmtTokens, inRange, pctOf, type WeeklyWindow } from "./weekly-common.ts";
import type { WhereRound } from "./where-rounds.ts";
import { isHeavy, medianOf } from "./where-stats.ts";

// 第三題：該把力氣花在哪一站。純函式。規則見 specs/weekly-conclusion/design.md 6.2。

export interface FocusOptions {
  ratio: number; // monitor.outliers.ratio_to_median，已套預設
  minRuns: number; // monitor.outliers.min_runs，已套預設
}

interface StationHeavy {
  station: Station;
  rounds: number;
  heavy: { round: WhereRound; times: number }[];
  extra: number;
  redoRate: number;
}

function redoRate(rounds: readonly WhereRound[]): number {
  const counts = new Map<string, number>();
  for (const r of rounds) {
    if (r.task !== null) counts.set(String(r.task), (counts.get(String(r.task)) ?? 0) + 1);
  }
  if (counts.size === 0) return 0;
  return [...counts.values()].filter((n) => n >= 2).length / counts.size;
}

function analyse(rounds: readonly WhereRound[], o: FocusOptions): StationHeavy[] {
  const out: StationHeavy[] = [];
  for (const station of STATIONS) {
    const mine = rounds.filter((r) => r.station === station);
    const toks = mine.flatMap((r) => (r.tokens === null ? [] : [r.tokens]));
    if (toks.length === 0 || toks.length < o.minRuns) continue; // 整站不比
    const median = medianOf(toks);
    if (median === null) continue;
    const heavy = mine
      .filter((r) => r.tokens !== null && isHeavy(r.tokens, median, o.ratio))
      .map((r) => ({ round: r, times: (r.tokens as number) / median }));
    if (heavy.length === 0) continue;
    out.push({
      station,
      rounds: mine.length,
      heavy,
      extra: heavy.reduce((s, h) => s + ((h.round.tokens as number) - median), 0),
      redoRate: redoRate(mine),
    });
  }
  return out;
}

// 兩站比較：回 [負數表示 a 在前, 用到的規則]。
function compare(a: StationHeavy, b: StationHeavy): [number, string | null] {
  if (a.extra !== b.extra) return [b.extra - a.extra, null];
  if (a.redoRate !== b.redoRate) return [b.redoRate - a.redoRate, "重做率較高"];
  if (a.rounds !== b.rounds) return [b.rounds - a.rounds, "本週輪數較多"];
  return [STATIONS.indexOf(a.station) - STATIONS.indexOf(b.station), "站別順序在前"];
}

export function computeFocus(
  rounds: readonly WhereRound[],
  prevRounds: readonly WhereRound[],
  o: FocusOptions,
  win: WeeklyWindow,
): WeeklyQuestion {
  const week = rounds.filter((r) => inRange(r.at, win.from, win.to));
  const prev = prevRounds.filter((r) => inRange(r.at, win.prevFrom, win.from));
  const steps: WeeklyStep[] = [];
  const enough = week.length >= ROUNDS_MIN;
  steps.push({
    key: "enough",
    seen: [{ t: "本週共 " }, { t: `${week.length} 輪`, num: true }],
    standard: `至少 ${ROUNDS_MIN} 輪`,
    so: enough ? { verdict: "pass", text: "夠判斷" } : { verdict: "unknown", text: "不夠，先不判斷" },
    trace: { kind: "none", label: "這是本週輪數，沒有名單" },
  });
  if (!enough) {
    return {
      ok: true,
      conclusion: [{ t: "還不能判斷", verdict: "unknown" }],
      verdict: "unknown",
      steps,
      stopped_at: "enough",
      skipped_why: `本週要至少 ${ROUNDS_MIN} 輪，現在 ${week.length} 輪`,
    };
  }

  const tokenTotal = week.reduce((s, r) => s + (r.tokens ?? 0), 0);
  if (!week.some((r) => r.tokens !== null)) {
    steps.push({
      key: "heavy",
      seen: [{ t: "本週每一輪都缺 token" }],
      standard: "要有 token 才能比",
      so: { verdict: "unknown", text: "沒有資料" },
      trace: { kind: "none", label: "沒有 token 資料，沒有名單" },
    });
    return {
      ok: true,
      conclusion: [{ t: "token 資料都缺，看不出哪一站特別重", verdict: "unknown" }],
      verdict: "unknown",
      steps,
      stopped_at: "heavy",
      skipped_why: "本週每一輪都缺 token",
    };
  }

  const stations = analyse(week, o);
  const heavyCount = stations.reduce((s, x) => s + x.heavy.length, 0);
  steps.push({
    key: "heavy",
    seen: [{ t: "特別重的輪 " }, { t: `${heavyCount} 輪`, num: true }],
    standard: `token 達該站中位數的 ${o.ratio} 倍`,
    so: { verdict: "plain", text: heavyCount === 0 ? "沒有" : "有" },
    trace: { kind: "where", label: "各站各輪的 token 在「用在哪裡」" },
  });
  if (heavyCount === 0) {
    return {
      ok: true,
      conclusion: [{ t: "這週沒有特別重的輪" }],
      verdict: "plain",
      steps,
      stopped_at: null,
      skipped_why: null,
    };
  }

  // 每一站一步，由多到少排。
  const ranked = [...stations].sort((a, b) => compare(a, b)[0]);
  const shareOf = (x: number) => (tokenTotal > 0 ? pctOf(x, tokenTotal) : null);
  for (const s of ranked) {
    const share = shareOf(s.extra);
    steps.push({
      key: `station-${s.station}`,
      seen: [
        { t: `${s.station}：特別重 ` },
        { t: `${s.heavy.length} 輪`, num: true },
        { t: "，多花 " },
        { t: fmtTokens(s.extra), num: true },
        ...(share === null ? [] : [{ t: `，占本週 ${share}%` }]),
      ],
      standard: "多花 = 特別重的輪超出該站中位數的部分",
      so: { verdict: "plain", text: "只列出來" },
      trace: {
        kind: "tasks",
        label: `${s.station}特別重的輪`,
        rows: s.heavy
          .filter((h) => h.round.task !== null)
          .sort((a, b) => b.times - a.times)
          .map((h) => ({ task: h.round.task as number, value: `${h.times.toFixed(1)} 倍` })),
      },
    });
  }

  const top = ranked[0]!;
  const second = ranked[1];
  const tie = second === undefined ? null : compare(top, second)[0] === 0 ? null : compare(top, second)[1];
  const tieNote = tie === null ? "" : `（多花相同，依「${tie}」排第一）`;
  const topShare = shareOf(top.extra);
  steps.push({
    key: "top",
    seen: [{ t: "排第一的站：" }, { t: top.station, num: true }, { t: tieNote }],
    standard: "多花最多；平手依序看重做率、輪數、站別順序",
    so: { verdict: "watch", text: `先看${top.station}` },
    trace: { kind: "where", label: "到「用在哪裡」看這一站" },
  });

  const prevTop = analyse(prev, o).find((x) => x.station === top.station);
  const prevTotal = prev.reduce((s, r) => s + (r.tokens ?? 0), 0);
  steps.push({
    key: "prev",
    seen:
      prevTop === undefined
        ? [{ t: `上週${top.station}沒有特別重的輪，或資料不足` }]
        : [
            { t: `上週${top.station}多花 ` },
            { t: fmtTokens(prevTop.extra), num: true },
            ...(prevTotal > 0 ? [{ t: `，占 ${pctOf(prevTop.extra, prevTotal)}%` }] : []),
          ],
    standard: "只並排，不當理由",
    so: { verdict: "plain", text: "對照" },
    trace: { kind: "none", label: "上週的對照，沒有另一份名單" },
  });

  return {
    ok: true,
    conclusion: [
      { t: "先看：", verdict: "watch" },
      { t: top.station, num: true, verdict: "watch" },
      { t: `，多花 ${fmtTokens(top.extra)}${topShare === null ? "" : `，占本週 ${topShare}%`}` },
    ],
    verdict: "watch",
    steps,
    stopped_at: null,
    skipped_why: null,
  };
}
