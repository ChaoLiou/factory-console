import type { Box, Task } from "../../shared/model.ts";
import type { BlockView } from "../../shared/waiting-on.ts";
import { cellOf, CELLS } from "./layout.ts";
import { orderQueued, tasksInBox } from "./PipelineMap.tsx";

// 換框比對。純函式加一個模組變數。
// 「上次的框」只放在這個模組的記憶體裡：null 是這個分頁還沒畫過。不匯出，不寫進任何瀏覽器儲存。
let lastSeen: Map<number, Box> | null = null;

// 開著、place 不是 null 的任務，編號對到框。與 tasksInBox 同一個條件。
export function positionsOf(tasks: Task[]): Map<number, Box> {
  const out = new Map<number, Box>();
  for (const t of tasks) {
    if (t.state === "open" && t.place !== null) out.set(t.number, t.place.box);
  }
  return out;
}

// 畫在框裡的卡片：每一框排序後的前 rows 筆（rows 是 0 的框不收）。一排幾張要量寬才知道，這裡取每排至少一張的下限。
// kinds 是排隊任務的分類，順序要與產線圖畫的相同；沒給就不調整。
export function visibleNumbers(tasks: Task[], kinds: ReadonlyMap<number, BlockView> = new Map()): Set<number> {
  const out = new Set<number>();
  for (const c of CELLS) {
    for (const t of orderQueued(tasksInBox(tasks, c.box), kinds).slice(0, cellOf(c.box).rows)) out.add(t.number);
  }
  return out;
}

export function diffMoves(
  prev: Map<number, Box> | null,
  tasks: Task[],
  kinds: ReadonlyMap<number, BlockView> = new Map(),
): { next: Map<number, Box>; moved: number[] } {
  const next = positionsOf(tasks);
  if (prev === null) return { next, moved: [] };
  const visible = visibleNumbers(tasks, kinds);
  const moved: number[] = [];
  for (const [n, box] of next) {
    const before = prev.get(n);
    if (before !== undefined && before !== box && visible.has(n)) moved.push(n);
  }
  moved.sort((a, b) => a - b);
  return { next, moved };
}

export function takeMoves(tasks: Task[], kinds: ReadonlyMap<number, BlockView> = new Map()): number[] {
  const { next, moved } = diffMoves(lastSeen, tasks, kinds);
  lastSeen = next;
  return moved;
}

// 只給測試用。
export function resetLastSeen(): void {
  lastSeen = null;
}
