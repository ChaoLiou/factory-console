import type { Task } from "../../shared/model.ts";
import { compareSeverity } from "../../shared/severity.ts";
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

const MULTI_LABEL = "多標";
const MULTI_PR = "多PR";
const OFF_TABLE = "表外";

const FROM_CONTAINER = (t: string): string => `最久已執行 ${t}（從容器開始算）`;
const FROM_LABEL = (t: string): string => `最久已在這站 ${t}（從貼標籤算，讀不到容器）`;
const WAITED = (t: string): string => `最久已等 ${t}`;

const NONE: SubPart[] = [{ text: "沒有", href: null }];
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

interface Aged {
  task: Task;
  at: number;
  fromContainer: boolean;
}

// 最久的一筆：時間最早；相同取編號小的。讀不懂或沒有的時間不參與。
function oldest(items: Aged[]): Aged | null {
  let best: Aged | null = null;
  for (const it of items) {
    if (Number.isNaN(it.at)) continue;
    if (best === null || it.at < best.at || (it.at === best.at && it.task.number < best.task.number)) best = it;
  }
  return best;
}

function waitedSub(now: number, tasks: Task[], href: (n: number) => string): SubPart[] {
  const hit = oldest(tasks.map((task) => ({ task, at: parse(task.place?.since), fromContainer: false })));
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
  return parts.length === 0 ? NONE : parts;
}

export function computeCells(tasks: Task[], now: string, containers: Map<number, string | null>): StatusCell[] {
  const t = parse(now);
  const open = tasks.filter((x) => x.state === "open" && x.place !== null);
  const waiting = waitingTasks(tasks);
  const running = open.filter((x) => x.place?.state === "running");
  const queued = open.filter((x) => x.place?.state === "queued");
  const major = tasks.filter((x) => x.state === "open" && x.severity.level === "major");
  const majorWaiting = major.filter((x) => x.place?.state === "waiting").length;
  const anomaly = tasksInBox(tasks, "異常");

  const runningHit = oldest(
    running.map((task) => {
      const c = parse(containers.get(task.number));
      return Number.isNaN(c)
        ? { task, at: parse(task.place?.since), fromContainer: false }
        : { task, at: c, fromContainer: true };
    }),
  );
  const runningSub: SubPart[] =
    running.length === 0
      ? NONE
      : runningHit === null
        ? [{ text: "沒有時間", href: null }]
        : [
            {
              text: (runningHit.fromContainer ? FROM_CONTAINER : FROM_LABEL)(span(Math.max(0, t - runningHit.at))),
              href: `#/task/${runningHit.task.number}`,
            },
          ];

  return [
    {
      key: "waiting",
      title: `待決定 ${waiting.length} 筆`,
      sub: waiting.length === 0 ? NONE : waitedSub(t, waiting, (n) => `#/decide/${n}`),
    },
    {
      key: "major",
      title: `重大 ${major.length} 筆`,
      sub: major.length === 0 ? NONE : [{ text: `${majorWaiting} 筆待決定`, href: null }],
    },
    { key: "running", title: `進行中 ${running.length} 筆`, sub: runningSub },
    {
      key: "queued",
      title: `待派工 ${queued.length} 筆`,
      sub: queued.length === 0 ? NONE : waitedSub(t, queued, (n) => `#/task/${n}`),
    },
    { key: "anomaly", title: `異常 ${anomaly.length} 筆`, sub: anomalySub(tasks) },
  ];
}
