import { UnstyledButton } from "@mantine/core";
import type { ReactNode } from "react";
import type { Box, Task } from "../../shared/model.ts";
import { compareSeverity } from "../../shared/severity.ts";
import { Heading } from "../heading/Heading.tsx";
import { BANDS, CELLS, LINES, MAP_HEIGHT, MAP_WIDTH, type Cell } from "./layout.ts";
import { ScaledMap } from "../standing/ScaledMap.tsx";
import { TaskLink } from "./StationList.tsx";

// 每一框自己的圖示。SVG path，照定版畫面。
const ICON: Record<Exclude<Box, "異常">, string> = {
  入口: "M3 12h5l2 3h4l2-3h5M5 5h14l2 7v7H3v-7z",
  分辨: "M6 3v5a6 6 0 0 0 6 6M18 3v5a6 6 0 0 1-6 6v7",
  規格: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
  實作: "M8 7l-5 5 5 5M16 7l5 5-5 5M13 5l-2 14",
  審查: "M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14zM16 16l5 5",
  驗證: "M3 7h12v10H3zM15 10l6-3v10l-6-3",
  上線: "M12 16V4M6 10l6-6 6 6M4 20h16",
  監控: "M3 12h4l3-7 4 14 3-7h4",
  補資訊: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.5",
  待決定: "M12 3v18M12 6h7l2 2.5-2 2.5h-7M12 13H5l-2 2.5L5 18h7",
  不做: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM6 6l12 12",
  畫面分支: "M3 4h18v16H3zM3 9h18M9 9v11",
  規格關卡: "M5 21V4M5 4h11l-2 4 2 4H5",
  審查關卡: "M5 21V4M5 4h11l-2 4 2 4H5",
  驗證關卡: "M5 21V4M5 4h11l-2 4 2 4H5",
};

const RANK = { running: 0, waiting: 1, queued: 2 } as const;

// 現有的順序，不看等級：跑中、等廠主、排隊。等廠主照 since 由早到晚，找不到 since 的排最後。
export function compareSince(a: Task, b: Task): number {
  const pa = a.place;
  const pb = b.place;
  if (pa === null || pb === null) return a.number - b.number;
  if (RANK[pa.state] !== RANK[pb.state]) return RANK[pa.state] - RANK[pb.state];
  if (pa.state === "waiting") {
    const ta = pa.since === null ? Number.POSITIVE_INFINITY : Date.parse(pa.since);
    const tb = pb.since === null ? Number.POSITIVE_INFINITY : Date.parse(pb.since);
    if (ta !== tb) return ta < tb ? -1 : 1;
  }
  return a.number - b.number;
}

// 框內順序：先等級由高到低，同級再照 compareSince。
export function sortInBox(a: Task, b: Task): number {
  return compareSeverity(a.severity, b.severity) || compareSince(a, b);
}

export function tasksInBox(tasks: Task[], box: Box): Task[] {
  return tasks.filter((t) => t.state === "open" && t.place?.box === box).sort(sortInBox);
}

// 等廠主的任務：開著、place.state 是 waiting，照 compareSince 排（等最久的在最上，不看等級）。
// 右欄清單、現況列、圖的標題都用它，筆數因此一定相同。
export function waitingTasks(tasks: Task[]): Task[] {
  return tasks.filter((t) => t.state === "open" && t.place?.state === "waiting").sort(compareSince);
}

function BoxView({
  cell,
  tasks,
  now,
  onPick,
}: {
  cell: Cell;
  tasks: Task[];
  now: string;
  onPick: (box: Box) => void;
}): ReactNode {
  const waits = tasks.filter((t) => t.place?.state === "waiting").length;
  const runs = tasks.filter((t) => t.place?.state === "running").length;
  const tone = waits > 0 ? "has-waiting" : runs > 0 ? "has-running" : "idle";
  const shown = tasks.slice(0, cell.cap);
  const more = tasks.length - shown.length;
  const sub = waits > 0 ? `${waits} 筆等你` : `${tasks.length} 筆`;
  return (
    <div
      data-box={cell.box}
      className={`map-box ${tone}${cell.owner ? " owner" : ""}`}
      style={{ left: cell.x, top: cell.y, width: cell.w, height: cell.h }}
    >
      <UnstyledButton type="button" data-nav="" className="box-head" aria-label={`${cell.box}：${tasks.length} 筆`} onClick={() => onPick(cell.box)}>
        <span className="box-icon" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d={ICON[cell.box]} />
          </svg>
        </span>
        <span className="box-name">{cell.box}</span>
        <span className="box-count">{sub}</span>
      </UnstyledButton>
      {shown.map((t) => (
        <TaskLink key={t.number} task={t} now={now} showTitle={cell.w >= 170} compact />
      ))}
      {more > 0 ? (
        <UnstyledButton type="button" data-nav="" className="more" onClick={() => onPick(cell.box)}>
          ＋{more} 筆
        </UnstyledButton>
      ) : null}
      {cell.note === undefined ? null : <span className="box-note">{cell.note}</span>}
    </div>
  );
}

// 首頁的產線圖。框的位置、大小寫死在 layout.ts。
// 圖上每一筆任務是連到詳細頁的連結；唯一的按鈕是框名與「＋N 筆」，它們只換圖下面的清單。
export function PipelineMap({
  tasks,
  now,
  onPick,
}: {
  tasks: Task[];
  now: string;
  onPick: (box: Box) => void;
}): ReactNode {
  const anomaly = tasksInBox(tasks, "異常");
  const open = tasks.filter((t) => t.state === "open" && t.place !== null);
  const waiting = waitingTasks(tasks).length;
  return (
    <section id="open" aria-label="產線圖" className="pipeline-map">
      <Heading title="產品產線" sub={`${open.length} 筆開著 · ${waiting} 筆等你`} />
      {anomaly.length === 0 ? null : (
        <div data-anomaly="" className="map-anomaly">
          <Heading title="異常" sub={`${anomaly.length} 筆標籤對不上，先看一眼`} order={3} />
          {anomaly.map((t) => (
            <TaskLink key={t.number} task={t} now={now} />
          ))}
        </div>
      )}
      <ScaledMap>
        <div className="map-canvas" style={{ width: MAP_WIDTH, height: MAP_HEIGHT }}>
          {BANDS.map((b) => (
            <div key={b.row} className={`map-band ${b.row}`} style={{ top: b.y, height: b.h }}>
              <span className="band-name">
                {b.name}
                <span className="band-sub">{b.sub}</span>
              </span>
            </div>
          ))}
          <svg className="map-lines" aria-hidden="true" width={MAP_WIDTH} height={MAP_HEIGHT}>
            <defs>
              <marker id="map-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto">
                <path d="M0 0L8 4L0 8z" />
              </marker>
            </defs>
            <g fill="none" strokeWidth="2" markerEnd="url(#map-arrow)">
              {LINES.map((d) => (
                <path key={d} d={d} />
              ))}
            </g>
          </svg>
          {CELLS.map((c) => (
            <BoxView key={c.box} cell={c} tasks={tasksInBox(tasks, c.box)} now={now} onPick={onPick} />
          ))}
        </div>
      </ScaledMap>
    </section>
  );
}
