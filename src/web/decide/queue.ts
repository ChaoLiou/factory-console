import type { Task } from "../../shared/model.ts";
import { sortInBox, waitingTasks } from "../map/PipelineMap.tsx";

export interface Neighbours {
  index: number | null;
  total: number;
  prev: Task | null;
  next: Task | null;
}

// 決定頁的清單。右欄清單與前後筆都用它，不另寫一份比較。
export function decisionQueue(tasks: Task[]): Task[] {
  return waitingTasks(tasks).sort(sortInBox);
}

export function neighbours(queue: Task[], number: number): Neighbours {
  const i = queue.findIndex((t) => t.number === number);
  if (i < 0) return { index: null, total: queue.length, prev: null, next: null };
  return { index: i, total: queue.length, prev: queue[i - 1] ?? null, next: queue[i + 1] ?? null };
}

// 等最久的那一筆。主導覽「等你決定」的目標。
export function oldestWaiting(tasks: Task[]): Task | null {
  return waitingTasks(tasks)[0] ?? null;
}

// 主導覽「等你決定」的筆數標。0 不畫，超過 99 寫 99+。
export function navCount(n: number): string | null {
  if (n <= 0) return null;
  return n > 99 ? "99+" : String(n);
}
