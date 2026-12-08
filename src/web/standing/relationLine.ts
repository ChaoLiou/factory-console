import type { Task } from "../../shared/model.ts";
import { relatedCards } from "../../shared/related.ts";
import { relationOf, type RelationsState } from "../relations/useRelations.ts";

export const NO_DATA = "還沒有資料";

// 右欄卡上的關聯那一行：「關聯 N 筆 · 擋住 #A #B」。
// 沒給關係、讀取中、讀不到、沒有憑證，都寫「還沒有資料」。
export function relationLine(task: Task, relations: RelationsState | undefined, tasks: Task[]): string {
  if (relations === undefined) return NO_DATA;
  const rel = relationOf(relations, task.number);
  const state = relatedCards(task, rel, tasks);
  if (state.kind === "loading" || state.kind === "unreadable" || state.kind === "no-credential") return NO_DATA;
  const count = state.kind === "cards" ? state.cards.length : 0;
  const blocks = rel.status === "ok" ? rel.blocks.filter((n) => n !== task.number) : [];
  const tail = blocks.length === 0 ? "" : ` · 擋住 ${blocks.map((n) => `#${n}`).join(" ")}`;
  return `關聯 ${count} 筆${tail}`;
}
