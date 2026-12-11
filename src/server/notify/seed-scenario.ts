// 預覽情境 ?seed-notify=<值>：讓驗證站走得到空的、很多筆、讀取失敗。
// 只有 seed 模式才讀，github 模式連看都不看。設計見 specs/bell-notifications/design.md 6.2。
import type { Box, Task } from "../../shared/model.ts";
import type { NotificationItem, NotifyKind, Where } from "../../shared/notify.ts";
import type { Source } from "../config.ts";

export type SeedNotify = "empty" | "many" | "fail" | "fail-next";

const MODES: readonly string[] = ["empty", "many", "fail", "fail-next"];
export const MANY_COUNT = 130;
export const MANY_UNREAD = 12;
const STEP_MS = 20 * 60_000;
const HANDLED_AFTER_MS = 5 * 60_000;

export function seedNotifyMode(source: Source, raw: string | undefined): SeedNotify | null {
  if (source !== "seed" || raw === undefined || !MODES.includes(raw)) return null;
  return raw as SeedNotify;
}

// fail 每個請求都失敗；fail-next 只有帶游標（第二頁以後）的才失敗。
export function seedNotifyFails(mode: SeedNotify | null, hasAfter: boolean): boolean {
  return mode === "fail" || (mode === "fail-next" && hasAfter);
}

const box = (b: Box): Where => ({ type: "box", box: b });

const KINDS: readonly {
  kind: NotifyKind;
  key: string;
  from: Where;
  to: Where;
  reason: string | null;
  doneTo: Where;
}[] = [
  { kind: "decision", key: "decide", from: box("審查"), to: box("審查關卡"), reason: null, doneTo: box("驗證") },
  { kind: "info", key: "info", from: box("分辨"), to: box("待補充"), reason: null, doneTo: box("分辨") },
  { kind: "problem", key: "problem", from: box("實作"), to: box("異常"), reason: "預覽合成的異常", doneTo: box("實作") },
  { kind: "done", key: "done", from: box("上線"), to: { type: "closed" }, reason: null, doneTo: box("監控") },
];

const compare = (a: NotificationItem, b: NotificationItem): number => {
  const ta = Date.parse(a.at);
  const tb = Date.parse(b.at);
  if (ta !== tb) return tb - ta;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
};

// 決定性的：不用隨機，不讀時鐘。now 是 seed/now.txt 那一刻。
export function applySeedNotify(
  mode: SeedNotify | null,
  items: readonly NotificationItem[],
  tasks: readonly Task[],
  now: string,
): NotificationItem[] {
  if (mode === "empty") return [];
  if (mode !== "many") return [...items];
  const base = Date.parse(now);
  const pool = tasks.length > 0 ? tasks : null;
  const made: NotificationItem[] = [];
  for (let i = 0; i < MANY_COUNT; i += 1) {
    const k = KINDS[i % KINDS.length];
    const task = pool?.[i % pool.length];
    const atMs = base - (i + 1) * STEP_MS;
    const at = new Date(atMs).toISOString();
    const unread = i < MANY_UNREAD;
    made.push({
      id: `${task?.number ?? 1}.${k.key}.${Math.floor(atMs / 1000)}`,
      number: task?.number ?? 1,
      title: task?.title ?? "範例：預覽合成的通知",
      kind: k.kind,
      level: task?.severity?.level ?? null,
      from: k.from,
      to: k.to,
      reason: k.reason,
      at,
      handled: unread ? null : { to: k.doneTo, at: new Date(atMs + HANDLED_AFTER_MS).toISOString() },
    });
  }
  return [...items, ...made].sort(compare);
}
