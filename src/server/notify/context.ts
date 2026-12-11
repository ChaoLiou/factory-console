// 算通知要的兩樣外部資料：設定與主任務。
// 只用 reader 既有的方法與 readSettings；不新增出站連線。設計見 specs/bell-notifications/design.md 6.2。
import type { HandlingCtx } from "../../shared/handling.ts";
import type { GateSettings, Task } from "../../shared/model.ts";
import { NOTIFY_WINDOW_DAYS } from "../../shared/notify.ts";
import { readSettings } from "../settings/read.ts";
import type { ReadSource } from "../source/types.ts";

export const CONTEXT_TTL_MS = 5 * 60_000;
const DAY_MS = 86_400_000;
const GATE_STATUS = ["fac-needs-spec", "fac-in-pr", "fac-review-clean", "fac-review-flagged", "fac-evidence"];

export type ParentOf = (n: number) => number | null | "unknown";

export interface NotifyContext {
  // 設定。5 分鐘暫存；讀失敗當 null。
  settings(now: string): Promise<GateSettings | null>;
  // 只問需要的任務的主任務。讀失敗的那一筆回 "unknown"。
  parentOf(tasks: readonly Task[], now: string): Promise<ParentOf>;
  // 設定加主任務，給 taskHandling 用。設定讀不到時 settings 是 null，每個關卡都算要介入。
  handling(tasks: readonly Task[], now: string): Promise<HandlingCtx>;
}

type Entry = { parent: number | null | "unknown"; until: number }; // until 是 Infinity 就存到重啟

export function createNotifyContext(reader: ReadSource | undefined): NotifyContext {
  let settingsHeld: { value: GateSettings | null; until: number } | null = null;
  let settingsInflight: Promise<GateSettings | null> | null = null;
  const parents = new Map<number, Entry>();

  const settings = async (now: string): Promise<GateSettings | null> => {
    const t = Date.parse(now);
    if (settingsHeld !== null && t < settingsHeld.until) return settingsHeld.value;
    if (settingsInflight === null) {
      settingsInflight = (async () => {
        let value: GateSettings | null;
        try {
          const s = await readSettings(reader);
          value = s.status === "ok" ? s : null;
        } catch {
          value = null;
        }
        settingsHeld = { value, until: t + CONTEXT_TTL_MS };
        return value;
      })().finally(() => {
        settingsInflight = null;
      });
    }
    return settingsInflight;
  };

  const needsParent = (task: Task, floor: number): boolean => {
    if (task.state === "closed") {
      const at = task.closed_at === undefined ? Number.NaN : Date.parse(task.closed_at);
      return !Number.isNaN(at) && at >= floor;
    }
    return task.status_labels.some((l) => GATE_STATUS.includes(l));
  };

  const parentOf = async (tasks: readonly Task[], now: string): Promise<ParentOf> => {
    const t = Date.parse(now);
    const floor = t - NOTIFY_WINDOW_DAYS * DAY_MS;
    const missing = tasks.filter((task) => {
      if (!needsParent(task, floor)) return false;
      const held = parents.get(task.number);
      return held === undefined || t >= held.until;
    });
    await Promise.all(
      missing.map(async (task) => {
        try {
          if (!reader) throw new Error("沒有讀取來源");
          const raw = await reader.getRelations(task.number);
          parents.set(task.number, {
            parent: raw.parent ?? null,
            until: task.state === "closed" ? Number.POSITIVE_INFINITY : t + CONTEXT_TTL_MS,
          });
        } catch {
          // 失敗也記 5 分鐘，免得每個請求都重打。
          parents.set(task.number, { parent: "unknown", until: t + CONTEXT_TTL_MS });
        }
      }),
    );
    return (n) => parents.get(n)?.parent ?? null;
  };

  return {
    settings,
    parentOf,
    async handling(tasks, now) {
      const [s, of] = await Promise.all([settings(now), parentOf(tasks, now)]);
      const byNumber = new Map(tasks.map((task) => [task.number, task]));
      return {
        settings: s,
        parent: (task) => {
          const p = of(task.number);
          return typeof p === "number" ? (byNumber.get(p) ?? null) : null;
        },
      };
    },
  };
}
