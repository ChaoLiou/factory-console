import type { Box, Task } from "../../shared/model.ts";
import { cellOf, CELLS } from "./layout.ts";
import { tasksInBox } from "./PipelineMap.tsx";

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

// 真的畫在框裡的卡片：每一框排序後的前 cap 筆。
export function visibleNumbers(tasks: Task[]): Set<number> {
  const out = new Set<number>();
  for (const c of CELLS) {
    for (const t of tasksInBox(tasks, c.box).slice(0, cellOf(c.box).cap)) out.add(t.number);
  }
  return out;
}

export function diffMoves(
  prev: Map<number, Box> | null,
  tasks: Task[],
): { next: Map<number, Box>; moved: number[] } {
  const next = positionsOf(tasks);
  if (prev === null) return { next, moved: [] };
  const visible = visibleNumbers(tasks);
  const moved: number[] = [];
  for (const [n, box] of next) {
    const before = prev.get(n);
    if (before !== undefined && before !== box && visible.has(n)) moved.push(n);
  }
  moved.sort((a, b) => a - b);
  return { next, moved };
}

export function takeMoves(tasks: Task[]): number[] {
  const { next, moved } = diffMoves(lastSeen, tasks);
  lastSeen = next;
  return moved;
}

// 只給測試用。
export function resetLastSeen(): void {
  lastSeen = null;
}
