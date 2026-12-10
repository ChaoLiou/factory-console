// 在不在等。規則與 .factory/dispatch.py 的 waiting_on 逐條對應，只在這裡寫一份。
// 對照 dispatch.py 的測試在 waiting-on.dispatch.test.ts：派工改了規則，那一支會紅。
//
// 只看 GitHub 的 blocked-by 欄位（Relations），不看內文。
// 只有 place.state === "queued" 的任務會被分類：進行中的在跑、等廠主的在等廠主，
// 兩者派工都不會因擋住者而不派。

import type { Box, Relations, RelationsResponse, Task } from "./model.ts";

// 與前端的 RelationsState 同形。shared 不能 import 前端，所以在這裡寫結構。
export type RelationsInput =
  | { phase: "loading" }
  | { phase: "loaded"; status: RelationsResponse["status"]; relations: Record<number, Relations> }
  | { phase: "failed"; reason: string };

export interface Blocker {
  number: number;
  via: "self" | "parent";
  parent?: number;
  // 擋住者現在的框。不在清單裡是 null。
  box: Box | null;
}

export type BlockView =
  | { kind: "free" }
  | { kind: "waiting"; blockers: Blocker[] }
  | { kind: "unknown"; reason: string }
  | { kind: "pending" };

type WaitTask = Pick<Task, "number" | "place">;
type ListedTask = Pick<Task, "number" | "state" | "place">;

const FREE: BlockView = { kind: "free" };

// 待裁決的來源怎麼寫。字只來自固定的站名與「來源不明」，不引用標題、內文、留言。
// 產線圖、詳細頁、手機首頁都從這裡取，同一個字串對照。
export function sourceText(from: NonNullable<Task["place"]>["stopped_from"]): string | null {
  if (from === null) return null;
  return from === "來源不明" ? "來源不明" : `來源：${from}站`;
}

export function waitingOn(task: WaitTask, relations: RelationsInput, all: ListedTask[]): BlockView {
  const place = task.place;
  if (!place || place.state !== "queued") return FREE;
  if (!place.blocker_station) return FREE;

  if (relations.phase === "loading") return { kind: "pending" };
  if (relations.phase === "failed") return { kind: "unknown", reason: relations.reason };
  if (relations.status === "no-credential") return { kind: "unknown", reason: "沒有憑證，讀不到關係" };

  const mine = relations.relations[task.number];
  if (!mine || mine.status !== "ok") return { kind: "unknown", reason: mine?.reason ?? "這一筆的關係讀不到" };

  let parent: Relations | undefined;
  if (mine.parent !== null) {
    parent = relations.relations[mine.parent];
    if (!parent || parent.status !== "ok") return { kind: "unknown", reason: parent?.reason ?? "主任務的關係讀不到" };
  }

  const byNumber = new Map(all.map((t) => [t.number, t]));
  const found = new Map<number, Blocker>();
  const add = (numbers: number[], via: Blocker["via"], parentNumber?: number) => {
    for (const n of numbers) {
      if (n === task.number || found.has(n)) continue;
      const listed = byNumber.get(n);
      if (listed?.state === "closed") continue;
      found.set(n, {
        number: n,
        via,
        ...(via === "parent" && parentNumber !== undefined ? { parent: parentNumber } : {}),
        box: listed?.place?.box ?? null,
      });
    }
  };
  add([...mine.blocked_by, ...mine.blocked_by_unlisted], "self");
  if (parent && mine.parent !== null) add([...parent.blocked_by, ...parent.blocked_by_unlisted], "parent", mine.parent);

  if (found.size === 0) return FREE;
  return { kind: "waiting", blockers: [...found.values()].sort((a, b) => a.number - b.number) };
}
