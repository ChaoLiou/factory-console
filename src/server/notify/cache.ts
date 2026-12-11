// 通知用的任務暫存。只在行程記憶體裡，重啟就沒了。
// /api/poll 成功時餵它；/api/notifications 先看它新不新鮮，過期才自己讀一次。
// 設計見 specs/bell-notifications/design.md 6.2。
import type { Task } from "../../shared/model.ts";

export const FRESH_MS = 30_000;

export interface NotifySnapshot {
  now: string;
  tasks: readonly Task[];
}

export interface NotifyCache {
  feed(input: NotifySnapshot): void;
  // 超過 30 秒、或沒餵過回 null。
  fresh(now: string): NotifySnapshot | null;
  // 新鮮就回暫存；否則跑 read。同時進來的過期請求共用同一個進行中的讀取。
  // read 失敗就丟出去，不餵，舊的留著。
  load(now: string, read: () => Promise<NotifySnapshot>): Promise<NotifySnapshot>;
}

export function createNotifyCache(): NotifyCache {
  let held: NotifySnapshot | null = null;
  let inflight: Promise<NotifySnapshot> | null = null;

  const fresh = (now: string): NotifySnapshot | null => {
    if (held === null) return null;
    const age = Date.parse(now) - Date.parse(held.now);
    if (Number.isNaN(age) || age > FRESH_MS) return null;
    return held;
  };

  return {
    feed(input) {
      held = input;
    },
    fresh,
    load(now, read) {
      const hit = fresh(now);
      if (hit !== null) return Promise.resolve(hit);
      if (inflight === null) {
        inflight = read()
          .then((snap) => {
            held = snap;
            return snap;
          })
          .finally(() => {
            inflight = null;
          });
      }
      return inflight;
    },
  };
}
