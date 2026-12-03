import { Badge, Box, Card, Group, Text as MText, Title } from "@mantine/core";
import { useState, type ReactNode } from "react";
import { STATIONS, type PathEdge, type Task } from "../../shared/model.ts";
import { StationPanel } from "./StationPanel.tsx";

// 八站橫排。停靠點（fac-needs-info 等）排在下面一列。
const X0 = 60;
const DX = 120;
const Y_STATION = 60;
const Y_STOP = 190;
const STOPS = ["fac-needs-info", "fac-needs-decision", "fac-wont-do"];

// 四種樣子：走過、現在、沒走、異常。沒走的一律灰色。
const GRAY = "#c8c8c8";
const LOOK = {
  visited: { fill: "#2e7d32", text: "#ffffff" },
  current: { fill: "#1565c0", text: "#ffffff" },
  unvisited: { fill: GRAY, text: "#6b6b6b" },
  anomaly: { fill: "#c62828", text: "#ffffff" },
} as const;

type Look = keyof typeof LOOK;

function positions(extra: string[]): Map<string, { x: number; y: number }> {
  const pos = new Map<string, { x: number; y: number }>();
  STATIONS.forEach((s, i) => pos.set(s, { x: X0 + i * DX, y: Y_STATION }));
  const stops = [...STOPS, ...extra.filter((e) => !STOPS.includes(e))];
  stops.forEach((s, i) => pos.set(s, { x: X0 + (i + 1) * DX, y: Y_STOP }));
  return pos;
}

function Edge({ edge, pos }: { edge: PathEdge; pos: Map<string, { x: number; y: number }> }): ReactNode {
  const a = pos.get(edge.from);
  const b = pos.get(edge.to);
  if (!a || !b) return null;
  const walked = edge.count > 0;
  const stroke = walked ? "#37474f" : GRAY;
  const mx = (a.x + b.x) / 2;
  const sameRow = a.y === b.y;
  const adjacent = sameRow && Math.abs(a.x - b.x) === DX;
  // 相鄰的站畫直線。其他畫弧：同一列往上拱，跨列往旁邊彎。
  // 跨越越遠的弧拱得越高，但不超出畫布。
  const lift = sameRow ? -(8 + Math.min(Math.abs(a.x - b.x) / 40, 22)) : 0;
  const d = adjacent
    ? `M ${a.x} ${a.y} L ${b.x} ${b.y}`
    : sameRow
      ? `M ${a.x} ${a.y - 24} Q ${mx} ${a.y - 24 + lift * 2} ${b.x} ${b.y - 24}`
      : `M ${a.x} ${a.y + 24} Q ${mx} ${(a.y + b.y) / 2} ${b.x} ${b.y - 18}`;
  const ly = adjacent ? a.y - 8 : sameRow ? a.y - 24 + lift - 2 : (a.y + b.y) / 2;
  return (
    <g
      className={`edge ${walked ? "walked" : "unwalked"}${edge.required ? "" : " off-table"}`}
      data-from={edge.from}
      data-to={edge.to}
      data-count={edge.count}
    >
      <path d={d} fill="none" stroke={stroke} strokeWidth={walked ? 2.5 : 1.5} strokeDasharray={edge.required ? undefined : "4 3"} markerEnd="url(#arrow)" />
      {edge.count >= 2 ? (
        <text x={mx} y={ly} textAnchor="middle" fontSize="13" fontWeight="bold" fill="#37474f">
          {edge.count}
        </text>
      ) : null}
      {edge.required ? null : (
        <text x={mx} y={ly + 14} textAnchor="middle" fontSize="11" fill="#c62828">
          表外的路
        </text>
      )}
    </g>
  );
}

export function LineView({ task, initialSelected = null }: { task: Task; initialSelected?: string | null }): ReactNode {
  const [selected, setSelected] = useState<string | null>(initialSelected);
  const line = task.line;
  const extra = [...line.unknown_labels, ...line.edges.flatMap((e) => [e.from, e.to])].filter(
    (n) => !(STATIONS as readonly string[]).includes(n),
  );
  const pos = positions([...new Set(extra)]);
  const stopNodes = [...pos.keys()].filter((k) => !(STATIONS as readonly string[]).includes(k));
  const chosen = line.stations.find((s) => s.station === selected) ?? null;
  const width = X0 * 2 + DX * 7;

  const lookOf = (visited: boolean, current: boolean): Look =>
    !visited ? "unvisited" : line.anomaly ? "anomaly" : current ? "current" : "visited";

  return (
    <Card
      component="article"
      withBorder
      id={`task-${task.number}`}
      className={`task${line.anomaly ? " anomaly" : ""}`}
      data-task={task.number}
    >
      <Box component="header">
        <Title order={2} size="h4">
          #{task.number}　{task.title}
        </Title>
        <Group gap="xs" my="xs" className="labels">
          {task.status_labels.map((l) => (
            <Badge key={l} className="label status" variant="light" color="blue" tt="none">{l}</Badge>
          ))}
          {task.kind_labels.map((l) => (
            <Badge key={l} className="label kind" variant="outline" color="grape" tt="none">{l}</Badge>
          ))}
          {task.state === "closed" ? <Badge className="label closed" variant="default" tt="none">已關掉</Badge> : null}
          {line.anomaly ? <Badge className="label anomaly-flag" variant="filled" color="red" tt="none">異常</Badge> : null}
          {line.unknown_labels.map((l) => (
            <Badge key={l} className="label unknown" variant="dot" color="orange" tt="none">表外的標籤：{l}</Badge>
          ))}
        </Group>
        {line.anomaly ? <MText className="anomaly-reasons">{line.anomaly_reasons.join("；")}</MText> : null}
        {line.waiting.length > 0 ? <MText className="waiting-note">等廠主：{line.waiting.join("；")}</MText> : null}
      </Box>

      <svg viewBox={`0 0 ${width} 250`} role="img" aria-label={`#${task.number} 的產品產線`} width="100%">
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#78909c" />
          </marker>
        </defs>
        {line.edges.map((e) => (
          <Edge key={`${e.from}->${e.to}`} edge={e} pos={pos} />
        ))}
        {stopNodes.map((n) => {
          const p = pos.get(n)!;
          const hit = line.current === n;
          const walked = line.edges.some((e) => e.to === n && e.count > 0);
          return (
            <g key={n} className={`stop ${walked ? "visited" : "unvisited"}`} data-stop={n}>
              <rect x={p.x - 50} y={p.y - 18} width="100" height="36" rx="6" fill={hit ? LOOK.current.fill : walked ? LOOK.visited.fill : GRAY} />
              <text x={p.x} y={p.y + 4} textAnchor="middle" fontSize="11" fill={hit || walked ? "#ffffff" : "#6b6b6b"}>
                {n}
              </text>
            </g>
          );
        })}
        {line.stations.map((s) => {
          const p = pos.get(s.station)!;
          const look = lookOf(s.visited, s.current);
          const c = LOOK[look];
          return (
            <g
              key={s.station}
              className={`station ${look}`}
              data-station={s.station}
              role="button"
              tabIndex={0}
              aria-pressed={selected === s.station}
              style={{ cursor: "pointer" }}
              onClick={() => setSelected(selected === s.station ? null : s.station)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") setSelected(selected === s.station ? null : s.station);
              }}
            >
              <circle cx={p.x} cy={p.y} r="28" fill={c.fill} stroke={selected === s.station ? "#000000" : "none"} strokeWidth="3" strokeDasharray={look === "anomaly" ? "5 3" : undefined} />
              <text x={p.x} y={p.y + 5} textAnchor="middle" fontSize="15" fill={c.text}>
                {s.station}
              </text>
            </g>
          );
        })}
      </svg>

      {chosen ? <StationPanel station={chosen} pulls={task.pulls} task={task} /> : null}
    </Card>
  );
}
