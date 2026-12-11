import type { Box, Task } from "../../shared/model.ts";
import type { BlockView } from "../../shared/waiting-on.ts";
import { cellOf, CELLS } from "./layout.ts";
import { orderInBox, tasksInBox } from "./PipelineMap.tsx";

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

// 每一框現在一排畫幾張。產線圖量完寬就回報；沒回報過的框取每排一張。
const perRowOf = new Map<Box, number>();

export function reportPerRow(box: Box, perRow: number): void {
  perRowOf.set(box, perRow);
}

// 畫在框裡的卡片：每一框排序後的前 perRow × rows 筆（rows 是 0 的框不收），與 BoxCards 畫的相同。
// kinds 是排隊任務的分類，順序要與產線圖畫的相同；沒給就不調整。
export function visibleNumbers(tasks: Task[], kinds: ReadonlyMap<number, BlockView> = new Map()): Set<number> {
  const out = new Set<number>();
  for (const c of CELLS) {
    const cap = (perRowOf.get(c.box) ?? 1) * cellOf(c.box).rows;
    for (const t of orderInBox(tasksInBox(tasks, c.box), kinds).slice(0, cap)) out.add(t.number);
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
  perRowOf.clear();
}
