// 鈴鐺的通知：型別、常數與「未讀」判斷。前後端同一份，純函式。
// 設計見 specs/bell-notifications/design.md 6.1。
import type { Box } from "./model.ts";
import type { SeverityLevel } from "./severity.ts";

export type NotifyKind = "decision" | "info" | "problem" | "done";

// 從哪裡、到哪裡。box 是產線圖框；closed 是「做完了」。
export type Where = { type: "box"; box: Box } | { type: "closed" };

export interface NotificationItem {
  id: string; // `${number}.${key}.${epochSec}`
  number: number;
  title: string;
  kind: NotifyKind;
  level: SeverityLevel | null;
  from: Where;
  to: Where;
  // problem 才有：Line.anomaly_reasons 的第一條。
  reason: string | null;
  at: string; // ISO 8601
  handled: { to: Where; at: string } | null;
}

export interface NotificationPage {
  now: string;
  items: NotificationItem[];
  next: string | null;
  unread: number;
  total: number;
}

export interface ReadState {
  base: string;
  ids: readonly string[];
}

export const NOTIFY_PAGE_SIZE = 20;
export const NOTIFY_WINDOW_DAYS = 30;
export const READ_IDS_MAX = 200;

export const idPattern = /^\d+\.(spec|review|verify|decide|info|problem|done)\.\d+$/;

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

// 游標格式 `<ISO>|<id>`。不合格回 null。
export function parseCursor(raw: string): { at: string; id: string } | null {
  if (typeof raw !== "string") return null;
  const i = raw.indexOf("|");
  if (i < 0) return null;
  const at = raw.slice(0, i);
  const id = raw.slice(i + 1);
  if (!ISO.test(at) || Number.isNaN(Date.parse(at))) return null;
  if (!idPattern.test(id)) return null;
  return { at, id };
}

// 已處理不是未讀；at 不比 base 新不是；編號在已讀裡不是；其餘是。字典序比 ISO，同為 UTC。
export function isUnread(item: Pick<NotificationItem, "id" | "at" | "handled">, read: ReadState): boolean {
  if (item.handled !== null) return false;
  if (item.at <= read.base) return false;
  if (read.ids.includes(item.id)) return false;
  return true;
}
