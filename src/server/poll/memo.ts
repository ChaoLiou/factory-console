import type { Task } from "../../shared/model.ts";
import type { PullInfo, PullMemo, SpecFile, TimelineEvent } from "../source/types.ts";

// /api/poll 專用的暫存。只在記憶體裡，重啟就沒了，不寫檔。
// 鍵是 GitHub 給的 updated_at 或 sha。規則見 specs/pipeline-standing/design.md 6.1。

// updated_at 只到秒：同一秒內改了兩次、中間讀過，暫存會停在前一次。
// 所以距這次讀取的 now 不到這麼久的，一律重讀。
export const SETTLE_MS = 10_000;

// 這個 updated_at 夠舊、可以信它當鍵嗎。沒有或讀不懂都不信。
function settled(updatedAt: string | undefined, now: string): boolean {
  if (!updatedAt) return false;
  const u = Date.parse(updatedAt);
  const n = Date.parse(now);
  if (Number.isNaN(u) || Number.isNaN(n)) return false;
  return n - u > SETTLE_MS;
}

interface Entry<T> {
  updatedAt: string;
  value: T;
}

export interface Memo {
  // 一筆任務的時間線。鍵：任務編號與 updated_at。
  timeline(
    number: number,
    updatedAt: string | undefined,
    now: string,
    read: () => Promise<TimelineEvent[]>,
  ): Promise<TimelineEvent[]>;
  // 一次讀取用的 PR 暫存。鍵：PR 編號與 updated_at，而且 PR 不是開著的。
  forRead(now: string): PullMemo;
  // 已關掉任務的整理結果。鍵：任務編號。
  // updated_at 不夠舊、或 fingerprint 與上次不同，就重算。fingerprint 由呼叫端組，
  // 內容是會影響整理結果的其他輸入（state、動作紀錄、派工紀錄、PR、規格）。
  closedTask(number: number, updatedAt: string | undefined, now: string, fingerprint: string, build: () => Task): Task;
  // 規格檔案內容。鍵：sha。
  knownSpecs(): ReadonlyMap<string, string>;
  // 換成這一次讀到的。不在這一次的 sha 丟掉，暫存不會一直長。
  rememberSpecs(files: SpecFile[]): void;
}

export function createMemo(): Memo {
  // 每個編號只留最新的一格。updated_at 變了就覆蓋。
  const timelines = new Map<number, Entry<TimelineEvent[]>>();
  const pulls = new Map<number, Entry<PullInfo>>();
  const closed = new Map<number, { updatedAt: string; fingerprint: string; value: Task }>();
  let specs = new Map<string, string>();

  async function cached<T>(
    store: Map<number, Entry<T>>,
    number: number,
    updatedAt: string | undefined,
    now: string,
    cacheable: boolean,
    read: () => Promise<T>,
  ): Promise<T> {
    if (!cacheable || !settled(updatedAt, now)) return read();
    const hit = store.get(number);
    if (hit && hit.updatedAt === updatedAt) return hit.value;
    const value = await read();
    store.set(number, { updatedAt: updatedAt as string, value });
    return value;
  }

  return {
    timeline: (number, updatedAt, now, read) => cached(timelines, number, updatedAt, now, true, read),
    forRead: (now) => ({
      pull: (number, updatedAt, state, read) => cached(pulls, number, updatedAt, now, state !== "open", read),
    }),
    closedTask(number, updatedAt, now, fingerprint, build) {
      if (!settled(updatedAt, now)) return build();
      const hit = closed.get(number);
      if (hit && hit.updatedAt === updatedAt && hit.fingerprint === fingerprint) return hit.value;
      const value = build();
      closed.set(number, { updatedAt: updatedAt as string, fingerprint, value });
      return value;
    },
    knownSpecs: () => specs,
    rememberSpecs(files) {
      specs = new Map(files.map((f) => [f.sha, f.content]));
    },
  };
}
