import type { Task } from "../../shared/model.ts";
import { type BlockView, type RelationsInput, waitingOn } from "../../shared/waiting-on.ts";

// 排隊的任務各是哪一種。產線圖與狀態五格都從這裡拿，不各自過濾，兩邊的筆數因此一定相同。
// 只分類開著、place.state 是 queued 的任務；進行中的在跑、等廠主的在等廠主，都不是待派工。
export function classifyQueued(tasks: Task[], relations: RelationsInput): Map<number, BlockView> {
  const out = new Map<number, BlockView>();
  for (const t of tasks) {
    if (t.state !== "open" || t.place?.state !== "queued") continue;
    out.set(t.number, waitingOn(t, relations, tasks));
  }
  return out;
}

export interface QueuedCounts {
  free: number;
  waiting: number;
  unknown: number;
  pending: number;
}

export function countsOf(kinds: Map<number, BlockView>): QueuedCounts {
  const c: QueuedCounts = { free: 0, waiting: 0, unknown: 0, pending: 0 };
  for (const v of kinds.values()) c[v.kind === "free" ? "free" : v.kind] += 1;
  return c;
}

// 「不知道」與「還沒讀」的字。原因只看關係的狀態，不抄讀取回來的文字（那是外面來的資料）。
export function unknownNote(view: BlockView, relations: RelationsInput): string {
  if (view.kind === "pending") return "關係還沒讀";
  if (relations.phase === "loaded" && relations.status === "no-credential") return "不知道在不在等（沒有憑證，讀不到關係）";
  return "不知道在不在等（關係讀不到）";
}
