// 關聯與歷史的推導。純函式：不碰網路、不讀時鐘、不存。
// 關聯只讀 Relations 的五個欄位，不讀 Task.body。

import type { LabelEvent, Relations, Task } from "./model.ts";

// 與前端 useRelations 的 RelationView 同形。shared 不往 web 引。
export type RelationInput = { status: "loading" } | Relations;

// 順序固定，也是畫面上標籤的順序。
export type RelatedKind = "parent" | "child" | "blocked_by" | "blocks" | "mentioned_by";

export interface RelatedCard {
  number: number;
  // 非空，順序固定。
  kinds: RelatedKind[];
  // 不在已載入的清單裡是 null。
  task: Task | null;
}

export type RelatedState =
  | { kind: "loading" }
  | { kind: "unreadable"; reason: string }
  | { kind: "no-credential" }
  | { kind: "empty" }
  | { kind: "cards"; cards: RelatedCard[] };

const ORDER: RelatedKind[] = ["parent", "child", "blocked_by", "blocks", "mentioned_by"];

function numbersOf(r: Relations, kind: RelatedKind): number[] {
  switch (kind) {
    case "parent": return r.parent === null ? [] : [r.parent];
    case "child": return r.children;
    case "blocked_by": return r.blocked_by;
    case "blocks": return r.blocks;
    case "mentioned_by": return r.mentioned_by;
  }
}

export function relatedCards(task: Task, relation: RelationInput | undefined, tasks: Task[]): RelatedState {
  if (relation === undefined || relation.status === "loading") return { kind: "loading" };
  if (relation.status === "unreadable") return { kind: "unreadable", reason: relation.reason ?? "" };
  if (relation.status === "no-credential") return { kind: "no-credential" };

  const kindsByNumber = new Map<number, RelatedKind[]>();
  for (const kind of ORDER) {
    for (const n of numbersOf(relation, kind)) {
      if (n === task.number) continue;
      const kinds = kindsByNumber.get(n);
      if (!kinds) kindsByNumber.set(n, [kind]);
      else if (!kinds.includes(kind)) kinds.push(kind);
    }
  }

  const cards: RelatedCard[] = [...kindsByNumber].map(([number, kinds]) => ({
    number,
    kinds,
    task: tasks.find((t) => t.number === number) ?? null,
  }));
  // 先看第一種的固定順序，同種之內編號由小到大。
  cards.sort((a, b) => ORDER.indexOf(a.kinds[0] as RelatedKind) - ORDER.indexOf(b.kinds[0] as RelatedKind) || a.number - b.number);

  return cards.length === 0 ? { kind: "empty" } : { kind: "cards", cards };
}

// 由舊到新。at 是 GitHub 給的 UTC ISO 字串（結尾 Z），字串順序就是時間順序，不必讀時鐘。
// at 相同保持原順序（Array.prototype.sort 是穩定的）。
export function historyOf(task: Task): LabelEvent[] {
  return [...task.label_events].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
}
