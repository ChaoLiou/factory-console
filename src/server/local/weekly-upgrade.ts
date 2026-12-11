import type { Seg, Verdict, WeeklyQuestion, WeeklyStep, WeeklyTrace } from "../../shared/model.ts";
import {
  COVER_MIN_DAYS,
  CPU_WAIT_SHARE_PCT,
  REASON_TEXT,
  ROW_GAP_MAX_MS,
  SEGMENT_GAP_MAX_MS,
  STOP_SHARE_PCT,
} from "../../shared/weekly-rules.ts";
import type { DispatchRow } from "./dispatch-rounds-full.ts";
import { DAY_MS, inRange, iso, pctOf, type WeeklyWindow } from "./weekly-common.ts";

// 第一題：要不要升級。純函式。規則見 specs/weekly-conclusion/design.md 6.2。

type Reason = "usage-limit" | "github-quota" | "cpu";
interface TimedRow extends DispatchRow {
  ms: number; // 這一列代表的時間
}

function timed(rows: DispatchRow[], to: number): TimedRow[] {
  return rows.map((r, i) => {
    const next = i + 1 < rows.length ? rows[i + 1]!.at : to;
    return { ...r, ms: Math.max(0, Math.min(next - r.at, ROW_GAP_MAX_MS)) };
  });
}

function segments(
  rows: TimedRow[],
  match: (r: TimedRow) => boolean,
  reason: Reason,
  sharePct: (seg: TimedRow[]) => number | null,
): Extract<WeeklyTrace, { kind: "spans" }>["rows"] {
  const groups: TimedRow[][] = [];
  let cur: TimedRow[] | null = null;
  let prev: TimedRow | null = null;
  for (const r of rows) {
    if (match(r)) {
      if (cur !== null && prev !== null && match(prev) && r.at - prev.at <= SEGMENT_GAP_MAX_MS) cur.push(r);
      else {
        cur = [r];
        groups.push(cur);
      }
    } else {
      cur = null;
    }
    prev = r;
  }
  return groups
    .map((g) => {
      const last = g[g.length - 1]!;
      return { from: iso(g[0]!.at), to: iso(last.at + last.ms), reason, share_pct: sharePct(g) };
    })
    .reverse(); // 由新到舊
}

const hours = (ms: number) => `${(ms / 3_600_000).toFixed(1)} 小時`;

export function computeUpgrade(all: readonly DispatchRow[], win: WeeklyWindow): WeeklyQuestion {
  const rows = timed(
    all.filter((r) => inRange(r.at, win.from, win.to)).sort((a, b) => a.at - b.at),
    win.to,
  );
  const busy = rows.filter((r) => r.running || r.halt !== null);
  const busyMs = busy.reduce((s, r) => s + r.ms, 0);
  const coverDays =
    rows.length === 0 ? 0 : Math.round(((rows[rows.length - 1]!.at - rows[0]!.at) / DAY_MS) * 10) / 10;

  const steps: WeeklyStep[] = [];
  const enough = coverDays >= COVER_MIN_DAYS && busyMs > 0;
  steps.push({
    key: "enough",
    seen: [
      { t: "派工紀錄涵蓋 " },
      { t: `${coverDays} 天`, num: true },
      { t: "，有事做 " },
      { t: hours(busyMs), num: true },
    ],
    standard: `涵蓋至少 ${COVER_MIN_DAYS} 天，而且有事做`,
    so: enough ? { verdict: "pass", text: "夠判斷" } : { verdict: "unknown", text: "不夠，先不判斷" },
    trace: { kind: "none", label: "這是紀錄本身的涵蓋範圍，沒有名單" },
  });
  if (!enough) {
    return {
      ok: true,
      conclusion: [{ t: "還不能判斷", verdict: "unknown" }],
      verdict: "unknown",
      steps,
      stopped_at: "enough",
      skipped_why:
        coverDays < COVER_MIN_DAYS
          ? `派工紀錄本週只涵蓋 ${coverDays} 天，還差 ${Math.round((COVER_MIN_DAYS - coverDays) * 10) / 10} 天`
          : "本週派工紀錄裡沒有有事做的時間",
    };
  }

  const haltStep = (key: "claude" | "github", reason: "usage-limit" | "github-quota", name: string) => {
    const ms = rows.filter((r) => r.halt === reason).reduce((s, r) => s + r.ms, 0);
    const share = pctOf(ms, busyMs);
    const hit = share >= STOP_SHARE_PCT;
    const step: WeeklyStep = {
      key,
      seen: [
        { t: `${name}：${REASON_TEXT[reason]} ` },
        { t: hours(ms), num: true },
        { t: "，占有事做時間 " },
        { t: `${share}%`, num: true, verdict: hit ? "over" : undefined },
      ],
      standard: `占有事做時間達 ${STOP_SHARE_PCT}% 算擋住`,
      so: hit ? { verdict: "over", text: "擋住了" } : { verdict: "pass", text: "沒有明顯擋住" },
      trace: {
        kind: "spans",
        label: `${name}擋住的時段`,
        rows: segments(rows, (r) => r.halt === reason, reason, () => null),
      },
    };
    return { step, hit, share };
  };
  const claude = haltStep("claude", "usage-limit", "Claude");
  const github = haltStep("github", "github-quota", "GitHub");
  steps.push(claude.step, github.step);

  const withMachine = busy.filter((r) => r.wait !== null);
  const machineMs = withMachine.reduce((s, r) => s + r.ms, 0);
  const waitMs = withMachine.reduce((s, r) => s + (r.wait as number) * r.ms, 0);
  const cpuShare = machineMs > 0 ? pctOf(waitMs, machineMs) : null;
  const cpuHit = cpuShare !== null && cpuShare >= CPU_WAIT_SHARE_PCT;
  const machineDays = new Set(rows.filter((r) => r.wait !== null).map((r) => Math.floor(r.at / DAY_MS))).size;
  steps.push({
    key: "cpu",
    seen:
      cpuShare === null
        ? [{ t: "本週沒有機器資料" }]
        : [
            { t: "有工作在等 CPU，占有事做時間 " },
            { t: `${cpuShare}%`, num: true, verdict: cpuHit ? "watch" : undefined },
            { t: `（有機器資料 ${machineDays} 天）` },
          ],
    standard: `占有事做時間達 ${CPU_WAIT_SHARE_PCT}% 算偏擠`,
    so:
      cpuShare === null
        ? { verdict: "unknown", text: "沒有資料" }
        : cpuHit
          ? { verdict: "watch", text: "偏擠，會變慢，但沒有停" }
          : { verdict: "pass", text: "不擠" },
    trace: {
      kind: "spans",
      label: "有工作在等 CPU 的時段",
      rows: segments(
        rows,
        (r) => r.wait !== null && r.wait > 0,
        "cpu",
        (g) => {
          const ms = g.reduce((s, r) => s + r.ms, 0);
          return ms > 0 ? pctOf(g.reduce((s, r) => s + (r.wait as number) * r.ms, 0), ms) : null;
        },
      ),
    },
  });

  const conclusion: Seg[] = [];
  let verdict: Verdict;
  const blocked = [claude, github].filter((x) => x.hit);
  if (blocked.length > 0) {
    verdict = "over";
    conclusion.push({ t: "先看：", verdict: "over" });
    const names: [typeof claude, string][] = [
      [claude, "Claude 用量上限"],
      [github, "GitHub 額度"],
    ];
    const parts = names.filter(([x]) => x.hit).map(([x, n]) => `${n}（${x.share}%）`);
    conclusion.push({ t: parts.join("、"), verdict: "over" });
    const rest = names.filter(([x]) => !x.hit).map(([, n]) => `${n}沒有明顯擋住`);
    if (cpuHit) rest.push("CPU 偏擠，會變慢，但沒有停");
    if (rest.length > 0) conclusion.push({ t: `。${rest.join("，")}` });
  } else if (cpuHit) {
    verdict = "watch";
    conclusion.push({ t: "CPU 偏擠，會變慢，但沒有停", verdict: "watch" });
  } else {
    verdict = "pass";
    conclusion.push({ t: "這週沒有明顯被擋", verdict: "pass" });
  }
  return { ok: true, conclusion, verdict, steps, stopped_at: null, skipped_why: null };
}
