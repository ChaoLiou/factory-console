import type { StandingRuns, Station, Task } from "../../shared/model.ts";
import { compareSeverity } from "../../shared/severity.ts";
import { HIGH_FACTOR } from "../../shared/trace-rules.ts";
import type { RelationsInput } from "../../shared/waiting-on.ts";
import { classifyQueued } from "../map/classify.ts";
import { tasksInBox, waitingTasks } from "../map/PipelineMap.tsx";

// 狀態五格的標題與副標。純函式：不讀時鐘，時間一律用呼叫的人給的 now。
// 異常三個縮寫的字串只寫在這一支；意思寫在 CONTEXT.md，前端不放。

export type CellKey = "waiting" | "major" | "running" | "queued" | "anomaly";
export interface SubPart {
  text: string;
  href: string | null;
}
export interface StatusCell {
  key: CellKey;
  title: string;
  sub: SubPart[];
}

const MULTI_LABEL = "多狀態";
const MULTI_PR = "多PR";
const OFF_TABLE = "例外";

const WAITED = (t: string): string => `最久已等 ${t}`;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function parse(at: string | null | undefined): number {
  return at === null || at === undefined ? Number.NaN : Date.parse(at);
}

// 時間長度的字，不帶「已等」。
function span(ms: number): string {
  if (ms >= DAY) {
    const days = Math.floor(ms / DAY);
    const hours = Math.floor((ms % DAY) / HOUR);
    return hours === 0 ? `${days} 天` : `${days} 天 ${hours} 小時`;
  }
  if (ms >= HOUR) return `${Math.floor(ms / HOUR)} 小時`;
  return `${Math.floor(ms / MINUTE)} 分鐘`;
}

// 最久的一筆：時間最早；相同取編號小的。讀不懂或沒有的時間不參與。
function oldest<T extends { task: Task; at: number }>(items: T[]): T | null {
  let best: T | null = null;
  for (const it of items) {
    if (Number.isNaN(it.at)) continue;
    if (best === null || it.at < best.at || (it.at === best.at && it.task.number < best.task.number)) best = it;
  }
  return best;
}

function waitedSub(now: number, tasks: Task[], href: (n: number) => string): SubPart[] {
  const hit = oldest(tasks.map((task) => ({ task, at: parse(task.place?.since) })));
  if (hit === null) return [{ text: "沒有等待時間", href: null }];
  return [{ text: WAITED(span(Math.max(0, now - hit.at))), href: href(hit.task.number) }];
}

function anomalySub(tasks: Task[]): SubPart[] {
  const inBox = tasksInBox(tasks, "異常");
  const reasons: [string, Task[]][] = [
    [MULTI_LABEL, inBox.filter((t) => t.status_labels.length >= 2)],
    [MULTI_PR, inBox.filter((t) => t.pulls.length >= 2)],
  ];
  const covered = new Set(reasons.flatMap(([, ts]) => ts.map((t) => t.number)));
  // 保底：在異常框、上面兩條都不成立，唯一剩下的路是狀態標籤不在派工表裡。
  reasons.push([OFF_TABLE, inBox.filter((t) => t.line.unknown_labels.length > 0 || !covered.has(t.number))]);
  const parts: SubPart[] = [];
  for (const [name, ts] of reasons) {
    if (ts.length === 0) continue;
    const top = [...ts].sort((a, b) => compareSeverity(a.severity, b.severity) || a.number - b.number)[0] as Task;
    parts.push({ text: `${name} ${ts.length} 筆`, href: `#/task/${top.number}` });
  }
  return parts;
}

// 進行中那一格：只在有開始時間的任務裡取站內時間最長的一筆。
// 有開始時間 ＝ 派工記了目前這一站的開始時間，而且它不早於這一站狀態標籤貼上的時間。
// 時間讀不到（runs 是 null 或 ok:false）時副標沒有字，不猜。
function runningSub(running: Task[], t: number, runs: StandingRuns | null): SubPart[] {
  if (runs === null || !runs.ok) return [];
  const candidates: { task: Task; station: Station; at: number }[] = [];
  for (const task of running) {
    const place = task.place;
    if (place === null) continue;
    const since = parse(place.since);
    if (Number.isNaN(since)) continue;
    const run = runs.runs.find((r) => r.task === task.number && r.station === place.box);
    if (run === undefined) continue;
    const at = parse(run.started_at);
    if (Number.isNaN(at) || at < since) continue;
    candidates.push({ task, station: run.station, at });
  }
  const hit = oldest(candidates);
  if (hit === null) return [];
  const elapsed = Math.max(0, t - hit.at);
  const typical = runs.typical[hit.station];
  const href = `#/task/${hit.task.number}`;
  if (typical !== undefined && elapsed >= typical * HIGH_FACTOR) {
    return [{ text: `⚠ #${hit.task.number} 已進行 ${span(elapsed)}（站內，平常 ${span(typical)}）`, href }];
  }
  return [{ text: `最久已進行 ${span(elapsed)}（站內）`, href }];
}

// ---- 卡：每張卡的全部筆數，與排好序的下段清單（status-cards-kpi 6.1）----

export interface CardItem {
  number: number;
  title: string | null;
  pill: string;
  alert: boolean;
  href: string;
}
export interface Card {
  key: CellKey;
  label: string;
  count: number;
  items: CardItem[];
  // 只有進行中卡可能是 true：runs 是 null 或 ok 是 false。
  failed: boolean;
}

// 膠囊的時間長度：持續時間，不是時間戳。小於 0 當 0，只寫一個單位，無條件捨去。
export function shortSpan(ms: number): string {
  const v = Math.max(0, ms);
  if (v >= DAY) return `${Math.floor(v / DAY)}天`;
  if (v >= HOUR) return `${Math.floor(v / HOUR)}時`;
  return `${Math.floor(v / MINUTE)}分`;
}

// 時間早的在前；讀不懂或沒有的排最後；相同（含都沒有）編號小的在前。
function bySince(a: Task, b: Task): number {
  const x = parse(a.place?.since);
  const y = parse(b.place?.since);
  const nx = Number.isNaN(x);
  const ny = Number.isNaN(y);
  if (nx !== ny) return nx ? 1 : -1;
  if (!nx && x !== y) return x - y;
  return a.number - b.number;
}

function itemOf(task: Task, pill: string, href: string, alert = false): CardItem {
  const title = typeof task.title === "string" && task.title !== "" ? task.title : null;
  return { number: task.number, title, pill, alert, href };
}

function sinceSpan(now: number, task: Task): string {
  const at = parse(task.place?.since);
  return Number.isNaN(now) || Number.isNaN(at) ? "" : shortSpan(now - at);
}

function anomalyReasons(task: Task): string {
  const names: string[] = [];
  if (task.status_labels.length >= 2) names.push(MULTI_LABEL);
  if (task.pulls.length >= 2) names.push(MULTI_PR);
  if (task.line.unknown_labels.length > 0 || names.length === 0) names.push(OFF_TABLE);
  return names.join("、");
}

function runningItems(running: Task[], now: number, runs: StandingRuns | null): CardItem[] {
  if (runs === null || !runs.ok || Number.isNaN(now)) return [];
  const found: { task: Task; station: Station; elapsed: number }[] = [];
  for (const task of running) {
    const place = task.place;
    if (place === null) continue;
    const since = parse(place.since);
    if (Number.isNaN(since)) continue;
    const run = runs.runs.find((r) => r.task === task.number && r.station === place.box);
    if (run === undefined) continue;
    const at = parse(run.started_at);
    if (Number.isNaN(at) || at < since) continue;
    found.push({ task, station: run.station, elapsed: Math.max(0, now - at) });
  }
  found.sort((a, b) => b.elapsed - a.elapsed || a.task.number - b.task.number);
  return found.map(({ task, station, elapsed }) => {
    const typical = runs.typical[station];
    const alert = typical !== undefined && elapsed >= typical * HIGH_FACTOR;
    const span = shortSpan(elapsed);
    return itemOf(task, alert ? `⚠ ${span}` : span, `#/task/${task.number}`, alert);
  });
}

// relations 沒給就當作還沒讀，與 computeCells 一樣：要等擋住者的站，排隊的任務不算待派工。
export function computeCards(
  tasks: Task[],
  now: string,
  runs: StandingRuns | null,
  relations: RelationsInput = { phase: "loading" },
): Card[] {
  const t = parse(now);
  const open = tasks.filter((x) => x.state === "open" && x.place !== null);
  const waiting = waitingTasks(tasks);
  const running = open.filter((x) => x.place?.state === "running");
  const kinds = classifyQueued(tasks, relations);
  const queued = open.filter((x) => kinds.get(x.number)?.kind === "free");
  const major = tasks.filter((x) => x.state === "open" && x.severity.level === "major");
  const anomaly = tasksInBox(tasks, "異常");
  const isMajor = (x: Task): boolean => x.severity.level === "major";

  const waitingItems = [...waiting].sort(bySince).map((x) => itemOf(x, sinceSpan(t, x), `#/decide/${x.number}`));
  const majorItems = [...major]
    .sort((a, b) => {
      const wa = a.place?.state === "waiting";
      const wb = b.place?.state === "waiting";
      if (wa !== wb) return wa ? -1 : 1;
      return bySince(a, b);
    })
    .map((x) => itemOf(x, x.place === null ? "—" : x.place.state === "waiting" ? "決定" : x.place.box, `#/task/${x.number}`));
  const runningList = runningItems(running, t, runs);
  const queuedItems = [...queued].sort(bySince).map((x) => itemOf(x, sinceSpan(t, x), `#/task/${x.number}`));
  const anomalyItems = [...anomaly]
    .sort((a, b) => Number(isMajor(b)) - Number(isMajor(a)) || a.number - b.number)
    .map((x) => itemOf(x, anomalyReasons(x), `#/task/${x.number}`));

  return [
    { key: "waiting", label: "待決定", count: waiting.length, items: waitingItems, failed: false },
    { key: "major", label: "重大", count: major.length, items: majorItems, failed: false },
    {
      key: "running",
      label: "進行中",
      count: running.length,
      items: runningList,
      failed: runs === null || !runs.ok,
    },
    { key: "queued", label: "待派工", count: queued.length, items: queuedItems, failed: false },
    { key: "anomaly", label: "異常", count: anomaly.length, items: anomalyItems, failed: false },
  ];
}

// relations 沒給就當作還沒讀：要等擋住者的站，排隊的任務不算待派工。
export function computeCells(
  tasks: Task[],
  now: string,
  runs: StandingRuns | null,
  relations: RelationsInput = { phase: "loading" },
): StatusCell[] {
  const t = parse(now);
  const open = tasks.filter((x) => x.state === "open" && x.place !== null);
  const waiting = waitingTasks(tasks);
  const running = open.filter((x) => x.place?.state === "running");
  // 待派工只算 free：在等、不知道在不在等、關係還沒讀的都不算。與產線圖同一份分類。
  const kinds = classifyQueued(tasks, relations);
  const queued = open.filter((x) => kinds.get(x.number)?.kind === "free");
  const major = tasks.filter((x) => x.state === "open" && x.severity.level === "major");
  const majorWaiting = major.filter((x) => x.place?.state === "waiting").length;
  const anomaly = tasksInBox(tasks, "異常");

  return [
    {
      key: "waiting",
      title: `待決定 ${waiting.length} 筆`,
      sub: waiting.length === 0 ? [] : waitedSub(t, waiting, (n) => `#/decide/${n}`),
    },
    {
      key: "major",
      title: `重大 ${major.length} 筆`,
      sub: major.length === 0 ? [] : [{ text: `${majorWaiting} 筆待決定`, href: null }],
    },
    { key: "running", title: `進行中 ${running.length} 筆`, sub: runningSub(running, t, runs) },
    {
      key: "queued",
      title: `待派工 ${queued.length} 筆`,
      sub: queued.length === 0 ? [] : waitedSub(t, queued, (n) => `#/task/${n}`),
    },
    { key: "anomaly", title: `異常 ${anomaly.length} 筆`, sub: anomalySub(tasks) },
  ];
}
