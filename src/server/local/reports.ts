import { lstatSync, realpathSync, statSync } from "node:fs";
import { join, sep } from "node:path";
import {
  REPORT_METRIC_NAMES,
  type ReportMetric,
  type ReportNext,
} from "../../shared/model.ts";
import { listDirCached, readTextCached, type FsCache } from "./fs-cache.ts";
import { readableFile } from "./traces.ts";

// 用量頁最後一區的報告。只讀，只在記憶體快取，不回任何路徑。

type ReadCache = Pick<FsCache, "listDirCached" | "readTextCached">;

const SHARED: ReadCache = { listDirCached, readTextCached };

const NAME_RE = /^(\d{4})-(\d{2})-(\d{2})\.md$/;
const DAY_MS = 86_400_000;

// 日期要是真的存在的日子。2026-02-30 不算。
function realDay(y: number, m: number, d: number): number | null {
  const ms = Date.UTC(y, m - 1, d);
  const back = new Date(ms);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== m - 1 || back.getUTCDate() !== d) return null;
  return ms;
}

function dateOfName(name: string): string | null {
  const m = NAME_RE.exec(name);
  if (m === null) return null;
  if (realDay(Number(m[1]), Number(m[2]), Number(m[3])) === null) return null;
  return name.slice(0, 10);
}

function realDirOf(dir: string): string {
  const realDir = realpathSync(dir);
  if (!statSync(realDir).isDirectory()) throw Object.assign(new Error("not a directory"), { code: "ENOTDIR" });
  return realDir;
}

// 子目錄、指到目錄外或指到非一般檔的符號連結不列。太大的照列，內容是 null。
function isListable(realDir: string, name: string): boolean {
  try {
    const path = join(realDir, name);
    const l = lstatSync(path);
    if (l.isFile()) return true;
    if (!l.isSymbolicLink()) return false;
    const target = realpathSync(path);
    return target.startsWith(realDir + sep) && statSync(target).isFile();
  } catch {
    return false;
  }
}

// 目錄不存在是 ok: true 空清單；其他錯（權限、不是目錄）是 ok: false。新到舊。
export function listReports(dir: string, cache: ReadCache = SHARED): { ok: boolean; dates: string[] } {
  let realDir: string;
  let names: readonly string[];
  try {
    realDir = realDirOf(dir);
    names = cache.listDirCached(realDir, { suffix: ".md" }).names;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return { ok: true, dates: [] };
    return { ok: false, dates: [] };
  }
  const dates: string[] = [];
  for (const name of names) {
    const date = dateOfName(name);
    if (date !== null && isListable(realDir, name)) dates.push(date);
  }
  dates.sort().reverse();
  return { ok: true, dates };
}

// 讀不到（不存在、符號連結出界、非一般檔、太大、讀取失敗）都是 null。失敗不快取。
export function readReport(dir: string, date: string, cache: ReadCache = SHARED): string | null {
  const name = `${date}.md`;
  if (dateOfName(name) === null) return null;
  try {
    const realDir = realDirOf(dir);
    const file = readableFile(realDir, realDir, name);
    if (file === null) return null;
    return cache.readTextCached(file);
  } catch {
    return null;
  }
}

const HEADING = "## 四個量測指標";

function cellsOf(line: string): string[] {
  let t = line.trim();
  if (t.startsWith("|")) t = t.slice(1);
  if (t.endsWith("|") && !t.endsWith("\\|")) t = t.slice(0, -1);
  return t.split(/(?<!\\)\|/).map((c) => c.trim());
}

function isSeparator(line: string): boolean {
  return /^[\s|:-]+$/.test(line) && line.includes("-");
}

// 固定四筆，順序固定。值照原文。
export function parseMetrics(text: string): ReportMetric[] {
  const lines = text.split(/\r?\n/);
  const rows: string[][] = [];
  const start = lines.findIndex((l) => l.trim() === HEADING);
  if (start >= 0) {
    let inTable = false;
    let header = true;
    for (let i = start + 1; i < lines.length; i++) {
      const line = lines[i]!.trim();
      if (line.startsWith("|")) {
        inTable = true;
        if (header) {
          header = false;
          continue;
        }
        if (isSeparator(line)) continue;
        rows.push(cellsOf(line));
        continue;
      }
      if (inTable) break;
      // 表之前遇到別的標題：表在別的標題底下，不算。
      if (line.startsWith("#")) break;
    }
  }
  return REPORT_METRIC_NAMES.map((name): ReportMetric => {
    const row = rows.find((r) => r[0] === name);
    if (row === undefined || row.length < 3) return { name, readable: false };
    return { name, readable: true, current: row[1]!, previous: row[2]! };
  });
}

function isoOfMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

// 「今天」是 nowMs 的 UTC 日期。今天等於下一份是準時。
export function computeNext(latest: string | null, everyDays: unknown, nowMs: number): ReportNext {
  if (latest === null) return { state: "none" };
  if (typeof everyDays !== "number" || !Number.isInteger(everyDays) || everyDays <= 0) {
    return { state: "no-interval", latest };
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(latest);
  const base = m === null ? null : realDay(Number(m[1]), Number(m[2]), Number(m[3]));
  if (base === null) return { state: "no-interval", latest };
  const nextMs = base + everyDays * DAY_MS;
  const today = Math.floor(nowMs / DAY_MS) * DAY_MS;
  const overdue = today > nextMs ? Math.round((today - nextMs) / DAY_MS) : 0;
  return { state: "ok", latest, every_days: everyDays, next: isoOfMs(nextMs), overdue_days: overdue };
}
