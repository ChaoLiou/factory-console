// 「被跳過的通知」紀錄。純函式：不讀時鐘、不碰網路、不存。
import type { GateName, PendingGate } from "./gate-notify.ts";

export type SkipReason = "按了知道了" | "被新的取代";

export interface SkippedEntry {
  number: number;
  title: string;
  gate: GateName;
  reason: SkipReason;
  at: string; // ISO 8601
}

export const SKIP_LIMIT = 50;

const GATES: readonly GateName[] = ["規格關卡", "審查關卡", "驗證關卡", "待補充", "待裁決"];
const REASONS: readonly SkipReason[] = ["按了知道了", "被新的取代"];

const keyOf = (e: { number: number; gate: GateName }) => `${e.number}:${e.gate}`;

// 新的在前，同編號同關卡只留新的，超過上限從尾端切掉。不改輸入。
export function addSkipped(
  list: readonly SkippedEntry[],
  batch: readonly PendingGate[],
  reason: SkipReason,
  at: string,
): SkippedEntry[] {
  const seen = new Set<string>();
  const added: SkippedEntry[] = [];
  for (const p of batch) {
    const k = keyOf(p);
    if (seen.has(k)) continue;
    seen.add(k);
    added.push({ number: p.number, title: p.title, gate: p.gate, reason, at });
  }
  const rest = list.filter((e) => !seen.has(keyOf(e)));
  return [...added, ...rest].slice(0, SKIP_LIMIT);
}

function parseEntry(raw: unknown): SkippedEntry | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.number !== "number" || !Number.isFinite(r.number)) return null;
  if (typeof r.title !== "string") return null;
  if (typeof r.gate !== "string" || !GATES.includes(r.gate as GateName)) return null;
  if (typeof r.reason !== "string" || !REASONS.includes(r.reason as SkipReason)) return null;
  if (typeof r.at !== "string") return null;
  return { number: r.number, title: r.title, gate: r.gate as GateName, reason: r.reason as SkipReason, at: r.at };
}

// 有沒有比上一次打開鈴鐺更新的通知。at 是 ISO 8601 UTC 字串，字典序比較。
export function hasUnread(list: readonly SkippedEntry[], seenAt: string | null): boolean {
  if (seenAt === null) return list.length > 0;
  return list.some((e) => e.at > seenAt);
}

// 任何一筆不合法就整份當空的，不留一半。
export function parseSkipped(raw: unknown): SkippedEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: SkippedEntry[] = [];
  for (const item of raw) {
    const e = parseEntry(item);
    if (!e) return [];
    out.push(e);
  }
  return out.slice(0, SKIP_LIMIT);
}
