import type { Task } from "../../shared/model.ts";
import type { RelationView } from "./useRelations.ts";

// 把任務清單與每一筆的 Relations 轉成先後圖的框與箭頭。純函式，不碰 DOM。

export const CLOSED = "已關掉";
export const WAITING = "等待中";
export const UNREADABLE_BOX = "關係讀不到";
export const CYCLE = "先後成環";

export const BOX_W = 160;
export const BOX_H = 64;
export const DX = 230;
export const DY = 88;
export const PAD = 20;

type TaskLite = Pick<Task, "number" | "title" | "state">;

export interface BlockedBox {
  id: string;
  number: number;
  title: string;
  // 標記文字。已關掉、等待中、關係讀不到、先後成環。開著而且沒在等的沒有標記。
  marks: string[];
  // 左上角。
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BlockedEdge {
  id: string;
  from: string;
  to: string;
  fromNumber: number;
  toNumber: number;
  // 以擋住者還開著或已關掉區分。已關掉的也畫。
  look: "open" | "closed";
}

export interface BlockedGraph {
  boxes: BlockedBox[];
  edges: BlockedEdge[];
  width: number;
  height: number;
}

const byNumber = (a: number, b: number): number => a - b;

// 擋住者裡在清單而且還開著的，由小到大。
export function openBlockers(blockedBy: number[], tasks: TaskLite[]): number[] {
  const open = new Set(tasks.filter((t) => t.state === "open").map((t) => t.number));
  return [...new Set(blockedBy)].filter((n) => open.has(n)).sort(byNumber);
}

export function graph(tasks: TaskLite[], relations: Record<number, RelationView>): BlockedGraph {
  const task = new Map(tasks.map((t) => [t.number, t]));

  // 每一組先後：只採信讀成功的那一筆自己的 blocked_by，擋住者要在清單裡。
  const blockers = new Map<number, Set<number>>();
  const pairs: [number, number][] = [];
  for (const t of [...tasks].sort((a, b) => a.number - b.number)) {
    const r = relations[t.number];
    if (r === undefined || r.status !== "ok") continue;
    for (const b of [...new Set(r.blocked_by)].sort(byNumber)) {
      if (!task.has(b)) continue;
      pairs.push([b, t.number]);
      const s = blockers.get(t.number) ?? new Set<number>();
      s.add(b);
      blockers.set(t.number, s);
    }
  }
  pairs.sort((p, q) => p[0] - q[0] || p[1] - q[1]);

  const numbers = [...new Set(pairs.flat())].sort(byNumber);
  if (numbers.length === 0) return { boxes: [], edges: [], width: 0, height: 0 };

  const blockersOf = (n: number): number[] => [...(blockers.get(n) ?? [])].sort(byNumber);

  // n 順著擋住者走，走得回自己就在環上。
  const inCycle = (n: number): boolean => {
    const seen = new Set<number>();
    const stack = [...blockersOf(n)];
    while (stack.length > 0) {
      const m = stack.pop()!;
      if (m === n) return true;
      if (seen.has(m)) continue;
      seen.add(m);
      stack.push(...blockersOf(m));
    }
    return false;
  };

  // 層次：沒有擋住者是 0，其餘是擋住者最深那層加一。
  // 走到正在算的那一筆（環）就略過那條，所以一定會結束。
  const memo = new Map<number, number>();
  const onStack = new Set<number>();
  const layerOf = (n: number): number => {
    const known = memo.get(n);
    if (known !== undefined) return known;
    if (onStack.has(n)) return -1;
    onStack.add(n);
    let layer = 0;
    for (const b of blockersOf(n)) {
      const l = layerOf(b);
      if (l >= 0) layer = Math.max(layer, l + 1);
    }
    onStack.delete(n);
    memo.set(n, layer);
    return layer;
  };

  const rows = new Map<number, number>();
  let maxLayer = 0;
  let maxRow = 0;
  const boxes: BlockedBox[] = numbers.map((n) => {
    const layer = layerOf(n);
    const row = rows.get(layer) ?? 0;
    rows.set(layer, row + 1);
    maxLayer = Math.max(maxLayer, layer);
    maxRow = Math.max(maxRow, row);
    const t = task.get(n)!;
    const r = relations[n];
    const marks: string[] = [];
    if (t.state === "closed") marks.push(CLOSED);
    else if (r !== undefined && r.status === "ok" && openBlockers(r.blocked_by, tasks).length > 0) marks.push(WAITING);
    if (r === undefined || r.status !== "ok") marks.push(UNREADABLE_BOX);
    if (inCycle(n)) marks.push(CYCLE);
    return {
      id: String(n),
      number: n,
      title: t.title,
      marks,
      x: PAD + layer * DX,
      y: PAD + row * DY,
      width: BOX_W,
      height: BOX_H,
    };
  });

  // 同層由編號小到大由上往下：numbers 已排序，row 依序給，所以成立。
  const edges: BlockedEdge[] = pairs.map(([from, to]) => ({
    id: `${from}->${to}`,
    from: String(from),
    to: String(to),
    fromNumber: from,
    toNumber: to,
    look: task.get(from)!.state === "closed" ? "closed" : "open",
  }));

  return {
    boxes,
    edges,
    width: PAD * 2 + maxLayer * DX + BOX_W,
    height: PAD * 2 + maxRow * DY + BOX_H,
  };
}
