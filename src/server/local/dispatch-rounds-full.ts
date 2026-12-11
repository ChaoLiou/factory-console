import { readTextCached, type FsCache } from "./fs-cache.ts";

// 讀派工紀錄 dispatch-rounds.jsonl 整檔。只讀。壞行略過。
// 簽名沒變（readTextCached 回同一份字串）就回上次整理好的清單。

export interface DispatchRow {
  at: number; // 毫秒
  running: boolean; // 數字大於 0，或編號陣列非空
  halt: string | null; // 空字串當 null
  wait: number | null; // machine.cpu.wait，0 到 1；沒有機器資料是 null
}

type ReadCache = Pick<FsCache, "readTextCached">;

const SHARED: ReadCache = { readTextCached };
const memo = new WeakMap<ReadCache, Map<string, { text: string; rows: DispatchRow[] }>>();

function rowOf(line: string): DispatchRow | null {
  let v: unknown;
  try {
    v = JSON.parse(line);
  } catch {
    return null;
  }
  if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (typeof o.at !== "string") return null;
  const at = Date.parse(o.at);
  if (Number.isNaN(at)) return null;
  const r = o.running;
  const running = typeof r === "number" ? r > 0 : Array.isArray(r) ? r.length > 0 : false;
  const halt = typeof o.halt === "string" && o.halt !== "" ? o.halt : null;
  const machine = o.machine;
  const cpu = typeof machine === "object" && machine !== null ? (machine as Record<string, unknown>).cpu : undefined;
  const w = typeof cpu === "object" && cpu !== null ? (cpu as Record<string, unknown>).wait : undefined;
  const wait = typeof w === "number" && Number.isFinite(w) && w >= 0 && w <= 1 ? w : null;
  return { at, running, halt, wait };
}

// 讀不到（檔不存在、不是檔）回 null。
export function readDispatchRows(path: string, cache: ReadCache = SHARED): DispatchRow[] | null {
  let text: string;
  try {
    text = cache.readTextCached(path);
  } catch {
    return null;
  }
  let byPath = memo.get(cache);
  if (byPath === undefined) {
    byPath = new Map();
    memo.set(cache, byPath);
  }
  const hit = byPath.get(path);
  if (hit !== undefined && hit.text === text) return hit.rows;
  const rows: DispatchRow[] = [];
  for (const line of text.split("\n")) {
    if (line.trim() === "") continue;
    const r = rowOf(line);
    if (r !== null) rows.push(r);
  }
  rows.sort((a, b) => a.at - b.at);
  byPath.set(path, { text, rows });
  return rows;
}
