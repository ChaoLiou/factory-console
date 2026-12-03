import type { Task } from "../../shared/model.ts";

// 已關掉的子任務數與總數。不在清單裡的子任務不計入。
export function progress(children: number[], tasks: Task[]): { closed: number; total: number } {
  const byNumber = new Map(tasks.map((t) => [t.number, t]));
  let closed = 0;
  let total = 0;
  for (const n of children) {
    const t = byNumber.get(n);
    if (t === undefined) continue;
    total += 1;
    if (t.state === "closed") closed += 1;
  }
  return { closed, total };
}
