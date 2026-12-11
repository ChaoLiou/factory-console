import { closeSync, openSync, readSync, statSync } from "node:fs";
import type { QuotaLine } from "../../shared/model.ts";

// 讀派工紀錄 dispatch-rounds.jsonl 的最後一行，取 GraphQL 額度。
// 只讀檔尾 TAIL_BYTES，不解析整檔。不碰 readFileSync／readdirSync，所以不走 fs-cache。
// 不記檔案內容，不記路徑。

export const STALE_AFTER_MIN = 10;
export const TAIL_BYTES = 64 * 1024;

const AT_FORMAT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const NONE: QuotaLine = { state: "none" };
const FAILED: QuotaLine = { state: "failed" };

// 測試用：換掉底層，數它被呼叫幾次。
export interface TailOps {
  statSync(path: string): { size: number; mtimeMs: number; isFile(): boolean };
  openSync(path: string, flags: "r"): number;
  readSync(fd: number, buf: Buffer, offset: number, length: number, position: number): number;
  closeSync(fd: number): void;
}

// 最後一行解析出來、與時鐘無關的部分。
type Parsed =
  | { kind: "none" }
  | { kind: "failed" }
  | { kind: "row"; atMs: number; remaining: number; limit: number; resetMs: number };

function num(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : undefined;
}

function isBlank(b: number): boolean {
  return b === 0x20 || b === 0x09 || b === 0x0a || b === 0x0d;
}

function parseTail(buf: Buffer, truncated: boolean): Parsed {
  let end = buf.length;
  while (end > 0 && isBlank(buf[end - 1]!)) end--;
  if (end === 0) return { kind: "none" };
  const nl = buf.lastIndexOf(0x0a, end - 1);
  // 緩衝區裡沒有換行，而檔案前面還有：這一行比讀的那一段還長。
  if (nl < 0 && truncated) return { kind: "failed" };
  let value: unknown;
  try {
    value = JSON.parse(buf.subarray(nl + 1, end).toString("utf8"));
  } catch {
    return { kind: "failed" };
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return { kind: "failed" };
  const o = value as Record<string, unknown>;
  const at = o.at;
  if (typeof at !== "string" || !AT_FORMAT.test(at)) return { kind: "failed" };
  const atMs = Date.parse(at);
  if (Number.isNaN(atMs)) return { kind: "failed" };
  const github = o.github;
  const g =
    typeof github === "object" && github !== null ? (github as Record<string, unknown>).graphql : undefined;
  if (typeof g !== "object" || g === null) return { kind: "none" };
  const { remaining, limit, reset } = g as Record<string, unknown>;
  const r = num(remaining);
  const l = num(limit);
  const s = num(reset);
  if (r === undefined || l === undefined || s === undefined) return { kind: "none" };
  return { kind: "row", atMs, remaining: r, limit: l, resetMs: s * 1000 };
}

function lineOf(p: Parsed, nowMs: number): QuotaLine {
  if (p.kind === "none") return NONE;
  if (p.kind === "failed") return FAILED;
  if (p.resetMs < nowMs) return NONE;
  return {
    state: "ok",
    remaining: p.remaining,
    limit: p.limit,
    reset_at: new Date(p.resetMs).toISOString(),
    as_of: new Date(p.atMs).toISOString(),
    ...(nowMs - p.atMs > STALE_AFTER_MIN * 60_000 ? { stale: true } : {}),
  };
}

export function createRoundsTail(ops: TailOps): (path: string, nowMs: number) => QuotaLine {
  // 鍵是 size 加 mtimeMs。只存「讀到的那一行的解析結果」，時鐘的判斷每次重算。
  const cache = new Map<string, { size: number; mtimeMs: number; parsed: Parsed }>();

  function read(path: string, size: number): Parsed {
    const len = Math.min(size, TAIL_BYTES);
    const buf = Buffer.alloc(len);
    const fd = ops.openSync(path, "r");
    try {
      let got = 0;
      while (got < len) {
        const n = ops.readSync(fd, buf, got, len - got, size - len + got);
        if (n <= 0) break;
        got += n;
      }
      return parseTail(buf.subarray(0, got), size > len);
    } finally {
      ops.closeSync(fd);
    }
  }

  return (path, nowMs) => {
    try {
      const st = ops.statSync(path);
      if (!st.isFile()) return FAILED;
      const hit = cache.get(path);
      if (hit && hit.size === st.size && hit.mtimeMs === st.mtimeMs) return lineOf(hit.parsed, nowMs);
      const parsed = st.size === 0 ? ({ kind: "none" } as const) : read(path, st.size);
      cache.set(path, { size: st.size, mtimeMs: st.mtimeMs, parsed });
      return lineOf(parsed, nowMs);
    } catch (err) {
      cache.delete(path);
      return (err as NodeJS.ErrnoException)?.code === "ENOENT" ? NONE : FAILED;
    }
  };
}

export const readGraphqlFromRounds = createRoundsTail({
  statSync: (p) => statSync(p),
  openSync: (p, f) => openSync(p, f),
  readSync: (fd, buf, off, len, pos) => readSync(fd, buf, off, len, pos),
  closeSync: (fd) => closeSync(fd),
});
