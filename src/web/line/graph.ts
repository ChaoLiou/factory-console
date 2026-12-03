import { STATIONS, type Line } from "../../shared/model.ts";

// 把一筆任務的 Line 轉成圖的框與箭頭。純函式，不碰 DOM。
// 位置照改版前：八站一列，停靠點與表外標籤排在下面一列。

export const X0 = 60;
export const DX = 120;
export const Y_STATION = 60;
export const Y_STOP = 190;
export const BOX_W = 104;
export const BOX_H = 40;
export const STOPS = ["fac-needs-info", "fac-needs-decision", "fac-wont-do"] as const;

// 框的四種樣子。沒走的一律灰。
export type BoxLook = "visited" | "current" | "unvisited" | "anomaly";
// 箭頭的兩種樣子。
export type EdgeLook = "walked" | "unwalked";

export interface GraphNode {
  id: string;
  kind: "station" | "stop";
  look: BoxLook;
  label: string;
  // 左上角。框的中心是 (x + BOX_W / 2, y + BOX_H / 2)。
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  look: EdgeLook;
  count: number;
  // 表外的路：虛線並標字。
  offTable: boolean;
  // 走過兩次以上才有，其他是 null。
  countLabel: string | null;
  // 表外的路才有，其他是 null。
  offTableLabel: string | null;
  // 箭頭接在框的哪一邊。相鄰往前的走側邊，其他走上或下，讓長的路拱過去。
  sourceSide: Side;
  targetSide: Side;
}

export type Side = "left" | "right" | "top" | "bottom";

export interface Graph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  // 全部框都看得到的範圍。
  width: number;
  height: number;
}

export const OFF_TABLE_LABEL = "表外的路";

const isStation = (n: string): boolean => (STATIONS as readonly string[]).includes(n);

function sidesOf(a: GraphNode | undefined, b: GraphNode | undefined): [Side, Side] {
  if (!a || !b) return ["right", "left"];
  if (a.y === b.y) {
    // 同一列：相鄰往前走側邊，其他從上面拱過去。
    return b.x - a.x === DX ? ["right", "left"] : ["top", "top"];
  }
  return a.y < b.y ? ["bottom", "top"] : ["top", "bottom"];
}

export function graph(line: Line): Graph {
  // 停靠點那一列：三個固定的，加上資料裡出現的其他標籤（照出現順序，不重複）。
  const extra = [...line.unknown_labels, ...line.edges.flatMap((e) => [e.from, e.to])].filter(
    (n) => !isStation(n) && !(STOPS as readonly string[]).includes(n),
  );
  const stops = [...STOPS, ...new Set(extra)];

  const nodes: GraphNode[] = [];
  const known = new Set<string>();

  for (const s of line.stations) {
    const i = STATIONS.indexOf(s.station);
    if (i < 0) continue;
    // 沒走過就是沒走；走過的裡面，異常優先，其次現在，其餘是走過。
    const look: BoxLook = !s.visited ? "unvisited" : line.anomaly ? "anomaly" : s.current ? "current" : "visited";
    nodes.push({
      id: s.station,
      kind: "station",
      look,
      label: s.station,
      x: X0 + i * DX - BOX_W / 2,
      y: Y_STATION - BOX_H / 2,
      width: BOX_W,
      height: BOX_H,
    });
    known.add(s.station);
  }

  stops.forEach((n, i) => {
    const hit = line.current === n;
    const walked = line.edges.some((e) => e.to === n && e.count > 0);
    nodes.push({
      id: n,
      kind: "stop",
      look: hit ? "current" : walked ? "visited" : "unvisited",
      label: n,
      x: X0 + (i + 1) * DX - BOX_W / 2,
      y: Y_STOP - BOX_H / 2,
      width: BOX_W,
      height: BOX_H,
    });
    known.add(n);
  });

  // 每一個 PathEdge 一條箭頭，不省略。
  const at = new Map(nodes.map((n) => [n.id, n]));
  const edges: GraphEdge[] = line.edges.map((e) => {
    const sides = sidesOf(at.get(e.from), at.get(e.to));
    return {
      id: `${e.from}->${e.to}`,
      from: e.from,
      to: e.to,
      look: e.count > 0 ? "walked" : "unwalked",
      count: e.count,
      offTable: !e.required,
      countLabel: e.count >= 2 ? String(e.count) : null,
      offTableLabel: e.required ? null : OFF_TABLE_LABEL,
      sourceSide: sides[0],
      targetSide: sides[1],
    };
  });

  const right = Math.max(...nodes.map((n) => n.x + n.width), 0);
  const bottom = Math.max(...nodes.map((n) => n.y + n.height), 0);
  return { nodes, edges, width: right + X0 - BOX_W / 2, height: bottom + 60 };
}
