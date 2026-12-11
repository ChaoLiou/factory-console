import type { Seg, Verdict, WeeklyQuestion, WeeklyStep, WeeklyTrace } from "../../shared/model.ts";
import { CHANGE_PCT, DONE_MIN_TASKS, REDO_STATIONS } from "../../shared/weekly-rules.ts";
import type { FactoryCommit } from "./factory-commits.ts";
import type { LogRow } from "./factory-log.ts";
import { inRange, iso, fmtDuration, fmtTokens, type WeeklyWindow } from "./weekly-common.ts";
import { medianOf } from "./where-stats.ts";
import type { WhereRound } from "./where-rounds.ts";

// 第二題：有沒有變好。純函式。規則見 specs/weekly-conclusion/design.md 6.2。

interface Done {
  task: number;
  tokens: number | null;
  ms: number | null;
  redo: number; // 有兩輪以上的（任務，站）組數
  groups: number; // 有一輪以上的（任務，站）組數
}

function sumOrNull(xs: (number | null)[]): number | null {
  let s = 0;
  let any = false;
  for (const x of xs) {
    if (x === null) continue;
    s += x;
    any = true;
  }
  return any ? s : null;
}

function doneTasks(rounds: readonly WhereRound[], win: WeeklyWindow) {
  const byTask = new Map<number, WhereRound[]>();
  for (const r of rounds) {
    if (r.task === null) continue;
    const l = byTask.get(r.task) ?? [];
    l.push(r);
    byTask.set(r.task, l);
  }
  const week: Done[] = [];
  const prev: Done[] = [];
  for (const [task, mine] of byTask) {
    const ship = mine.filter((r) => r.station === "上線");
    if (ship.length === 0) continue;
    const at = Math.min(...ship.map((r) => r.at));
    const bucket = inRange(at, win.from, win.to) ? week : inRange(at, win.prevFrom, win.from) ? prev : null;
    if (bucket === null) continue;
    const counts = new Map<string, number>();
    for (const r of mine) {
      if (r.station !== null && (REDO_STATIONS as readonly string[]).includes(r.station)) {
        counts.set(r.station, (counts.get(r.station) ?? 0) + 1);
      }
    }
    bucket.push({
      task,
      tokens: sumOrNull(mine.map((r) => r.tokens)),
      ms: sumOrNull(mine.map((r) => r.ms)),
      redo: [...counts.values()].filter((n) => n >= 2).length,
      groups: counts.size,
    });
  }
  const order = (a: Done, b: Done) => a.task - b.task;
  return { week: week.sort(order), prev: prev.sort(order) };
}

interface Change {
  verdict: Verdict;
  text: string;
}

function changeOf(prev: number | null, cur: number | null, fmt: (n: number) => string): Change {
  if (prev === null || cur === null) return { verdict: "unknown", text: "沒有資料" };
  if (prev === 0 && cur === 0) return { verdict: "plain", text: "沒有變化" };
  if (prev === 0) return { verdict: "worse", text: `從 0 到 ${fmt(cur)}` };
  const pct = Math.round(((cur - prev) / prev) * 100);
  const sign = pct > 0 ? "+" : "";
  const text = `${fmt(prev)} → ${fmt(cur)}（${sign}${pct}%）`;
  if (pct > CHANGE_PCT) return { verdict: "worse", text };
  if (pct < -CHANGE_PCT) return { verdict: "better", text };
  return { verdict: "plain", text: `${text}，沒有明顯變化` };
}

const pctText = (r: number) => `${Math.round(r * 100)}%`;

export function computeBetter(
  rounds: readonly WhereRound[],
  logRows: readonly LogRow[],
  commits: readonly FactoryCommit[] | null,
  win: WeeklyWindow,
): WeeklyQuestion {
  const { week, prev } = doneTasks(rounds, win);
  const steps: WeeklyStep[] = [];

  const listDone: WeeklyTrace = {
    kind: "tasks",
    label: "做完的任務（本週、上週）",
    rows: [
      ...week.map((d) => ({ task: d.task, value: "本週做完" })),
      ...prev.map((d) => ({ task: d.task, value: "上週做完" })),
    ],
  };
  const enough = week.length >= DONE_MIN_TASKS && prev.length >= DONE_MIN_TASKS;
  steps.push({
    key: "enough",
    seen: [
      { t: "本週做完 " },
      { t: `${week.length} 筆`, num: true },
      { t: "，上週做完 " },
      { t: `${prev.length} 筆`, num: true },
    ],
    standard: `兩週各至少 ${DONE_MIN_TASKS} 筆`,
    so: enough ? { verdict: "pass", text: "夠比" } : { verdict: "unknown", text: "不夠，先不比" },
    trace: listDone,
  });
  if (!enough) {
    return {
      ok: true,
      conclusion: [{ t: "還不能判斷", verdict: "unknown" }],
      verdict: "unknown",
      steps,
      stopped_at: "enough",
      skipped_why: `兩週各要至少 ${DONE_MIN_TASKS} 筆做完的任務，現在是本週 ${week.length} 筆、上週 ${prev.length} 筆`,
    };
  }

  const metric = (
    key: string,
    name: string,
    pick: (d: Done) => number | null,
    fmt: (n: number) => string,
  ) => {
    const med = (ds: Done[]) => medianOf(ds.flatMap((d) => (pick(d) === null ? [] : [pick(d) as number])));
    const p = med(prev);
    const c = med(week);
    const ch = changeOf(p, c, fmt);
    const rowsOf = (ds: Done[], tag: string) =>
      ds.flatMap((d) => (pick(d) === null ? [] : [{ task: d.task, value: `${tag} ${fmt(pick(d) as number)}` }]));
    const step: WeeklyStep = {
      key,
      seen: [{ t: `${name}中位數：` }, { t: ch.text, num: true, verdict: ch.verdict }],
      standard: `變化超過 ${CHANGE_PCT}% 才算，越低越好`,
      so: { verdict: ch.verdict, text: labelOf(ch.verdict) },
      trace: {
        kind: "tasks",
        label: `算進${name}中位數的任務（本週、上週）`,
        rows: [...rowsOf(week, "本週"), ...rowsOf(prev, "上週")],
      },
    };
    return { step, ch, name };
  };

  const rate = (ds: Done[]) => {
    const g = ds.reduce((s, d) => s + d.groups, 0);
    return g === 0 ? null : ds.reduce((s, d) => s + d.redo, 0) / g;
  };
  const tokens = metric("tokens", "token", (d) => d.tokens, fmtTokens);
  const time = metric("time", "跑多久", (d) => d.ms, fmtDuration);
  const redoCh = changeOf(rate(prev), rate(week), pctText);
  const redoRows = (ds: Done[], tag: string) =>
    ds.flatMap((d) =>
      d.groups === 0 ? [] : [{ task: d.task, value: `${tag} ${d.redo > 0 ? `重做 ${d.redo} 站` : "一輪"}` }],
    );
  const redoStep: WeeklyStep = {
    key: "redo",
    seen: [{ t: "重做率（實作、審查、驗證）：" }, { t: redoCh.text, num: true, verdict: redoCh.verdict }],
    standard: `變化超過 ${CHANGE_PCT}% 才算，越低越好`,
    so: { verdict: redoCh.verdict, text: labelOf(redoCh.verdict) },
    trace: { kind: "tasks", label: "算進重做率的任務（本週、上週）", rows: [...redoRows(week, "本週"), ...redoRows(prev, "上週")] },
  };
  steps.push(tokens.step, time.step, redoStep);

  const results = [
    { name: "token", ch: tokens.ch },
    { name: "跑多久", ch: time.ch },
    { name: "重做率", ch: redoCh },
  ];
  const better = results.filter((r) => r.ch.verdict === "better").length;
  const worse = results.filter((r) => r.ch.verdict === "worse").length;
  let conclusion: Seg[];
  let verdict: Verdict;
  if (better >= 2 && worse === 0) {
    verdict = "better";
    conclusion = [{ t: "變好", verdict: "better" }];
  } else if (worse >= 2 && better === 0) {
    verdict = "over";
    conclusion = [{ t: "變差", verdict: "over" }];
  } else {
    verdict = "plain";
    conclusion = [{ t: "看不出來" }, { t: `（${results.map((r) => `${r.name}${labelOf(r.ch.verdict)}`).join("，")}）` }];
  }
  steps.push({
    key: "overall",
    seen: [{ t: "變好 " }, { t: String(better), num: true }, { t: " 項，變差 " }, { t: String(worse), num: true }, { t: " 項" }],
    standard: "兩項以上同向，而且沒有反向",
    so: { verdict, text: conclusion[0]!.t },
    trace: { kind: "none", label: "結論由上面幾步推出來，沒有另一份名單" },
  });

  const log = logRows.filter((l) => inRange(l.at, win.prevFrom, win.to)).map((l) => ({ date: l.date, title: l.title }));
  const cs = commits === null ? null : commits.filter((c) => inRange(c.at, win.prevFrom, win.to)).map((c) => ({ sha: c.sha, at: iso(c.at) }));
  steps.push({
    key: "changes",
    seen: [
      { t: "兩週內帳本 " },
      { t: `${log.length} 列`, num: true },
      ...(cs === null ? [] : ([{ t: "，動過設定的 commit " }, { t: `${cs.length} 個`, num: true }] as Seg[])),
    ],
    standard: "只列出來，不判因果",
    so: { verdict: "plain", text: cs === null ? "commit 讀不到，只列帳本" : "只列出來" },
    trace: { kind: "changes", label: "這兩週工廠改了什麼", log, commits: cs },
  });

  return { ok: true, conclusion, verdict, steps, stopped_at: null, skipped_why: null };
}

function labelOf(v: Verdict): string {
  return v === "better" ? "變好" : v === "worse" ? "變差" : v === "unknown" ? "沒有資料" : "沒有明顯變化";
}
