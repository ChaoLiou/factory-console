import { readTextCached, type FsCache } from "./fs-cache.ts";

// 讀 docs/factory-log.md「## 帳」底下的表，取日期與「訊號」。只讀。

export interface LogRow {
  date: string; // YYYY-MM-DD
  at: number; // 當天 UTC 零點，毫秒
  title: string; // 訊號欄
}

type ReadCache = Pick<FsCache, "readTextCached">;

const SHARED: ReadCache = { readTextCached };
const memo = new WeakMap<ReadCache, Map<string, { text: string; rows: LogRow[] }>>();
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function parse(text: string): LogRow[] {
  const rows: LogRow[] = [];
  let inSection = false;
  for (const line of text.split("\n")) {
    if (/^##\s/.test(line)) {
      inSection = /^##\s+帳\s*$/.test(line);
      continue;
    }
    if (!inSection || !line.trim().startsWith("|")) continue;
    const cells = line
      .trim()
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((c) => c.trim());
    if (cells.length < 3) continue;
    const date = cells[0]!;
    if (!DATE.test(date)) continue; // 表頭、分隔線、日期壞的列
    const at = Date.parse(`${date}T00:00:00Z`);
    if (Number.isNaN(at)) continue;
    rows.push({ date, at, title: cells[2]! });
  }
  return rows;
}

// 讀不到回 null。沒有那一節回 []。
export function readLogRows(path: string, cache: ReadCache = SHARED): LogRow[] | null {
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
  const rows = parse(text);
  byPath.set(path, { text, rows });
  return rows;
}
