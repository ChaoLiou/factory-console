import { lstatSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { StandingRuns, Station } from "../../shared/model.ts";
import { STATION_SKILL } from "../line/table.ts";

// run log 的位置：.factory/runs/。控制台只讀目錄列表與檔案大小，不開檔案，不寫入。
// 檔名 YYYYMMDD-HHMMSS-<skill>-<任務>.jsonl。時間沒有時區，當成這台機器的本地時間（派工用 date 寫的）。

const NAME = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})-(fac-[a-z]+)-(\d+)\.jsonl$/;

const STATION_OF_SKILL = new Map<string, Station>(
  (Object.keys(STATION_SKILL) as Station[]).map((s) => [STATION_SKILL[s], s]),
);

// 本地時間 → ISO UTC。不存在的時間（13 月、2 月 30 日、25 點）回 null。
function isoOfLocal(y: number, mo: number, d: number, h: number, mi: number, s: number): string | null {
  const t = new Date(y, mo - 1, d, h, mi, s);
  if (
    t.getFullYear() !== y ||
    t.getMonth() !== mo - 1 ||
    t.getDate() !== d ||
    t.getHours() !== h ||
    t.getMinutes() !== mi ||
    t.getSeconds() !== s
  ) {
    return null;
  }
  return Number.isNaN(t.getTime()) ? null : t.toISOString();
}

type Run = StandingRuns["runs"][number];

// 每一次呼叫重掃，不快取。目錄讀不到回 ok: false。
export function readRuns(dir: string): Pick<StandingRuns, "ok" | "runs"> {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return { ok: false, runs: [] };
  }

  const latest = new Map<string, Run>();
  for (const name of names) {
    const m = NAME.exec(name);
    if (m === null) continue;
    const station = STATION_OF_SKILL.get(m[7]!);
    if (station === undefined) continue;
    const task = Number(m[8]);
    if (!Number.isSafeInteger(task)) continue;
    const started_at = isoOfLocal(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]));
    if (started_at === null) continue;
    try {
      // lstat：符號連結本身不是一般檔案，不跟。
      const st = lstatSync(join(dir, name));
      if (!st.isFile() || st.size === 0) continue;
    } catch {
      continue;
    }
    const key = `${task}|${station}`;
    const prev = latest.get(key);
    if (prev === undefined || started_at > prev.started_at) latest.set(key, { task, station, started_at });
  }

  const order = Object.keys(STATION_SKILL);
  const runs = [...latest.values()].sort(
    (a, b) => a.task - b.task || order.indexOf(a.station) - order.indexOf(b.station),
  );
  return { ok: true, runs };
}
