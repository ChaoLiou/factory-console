import { UnstyledButton } from "@mantine/core";
import { type CSSProperties, type ReactNode, useRef, useState } from "react";
import type { Box, Station, Task } from "../../shared/model.ts";
import { compareSeverity } from "../../shared/severity.ts";
import type { BlockView, RelationsInput } from "../../shared/waiting-on.ts";
import { Heading } from "../heading/Heading.tsx";
import { Icon } from "../icons/Icon.tsx";
import { BoxCollapse, BoxExpand, BoxIcon, GoBack, GoTo } from "../icons/index.ts";
import { classifyQueued, countsOf } from "./classify.ts";
import { BANDS, CELLS, type Cell, type Row, toggleExpanded, weightOf } from "./layout.ts";
import { MapCard } from "./MapCard.tsx";
import { MapLegend } from "./MapLegend.tsx";
import { StationNote, stoppedHere } from "./StationNote.tsx";
import { useCardsPerRow } from "./useCardsPerRow.ts";
import { useMoveFlash } from "./useMoveFlash.ts";

const RANK = { running: 0, waiting: 1, queued: 2 } as const;

// 現有的順序，不看等級：進行中、等廠主、排隊。等廠主照 since 由早到晚，找不到 since 的排最後。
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

// 排隊的任務的位置不動，只把它們之間的順序改成：在等的排在後面。
// 待派工、不知道在不在等、關係還沒讀的都在前面，彼此維持原本的順序（等級、編號）；其他狀態的任務也不動。
const GROUP = { free: 0, unknown: 0, pending: 0, waiting: 1 } as const;
export function orderQueued(list: Task[], kinds: ReadonlyMap<number, BlockView>): Task[] {
  const group = (t: Task): number => GROUP[kinds.get(t.number)?.kind ?? "free"];
  const queued = list.filter((t) => kinds.has(t.number));
  const sorted = queued.map((t, i) => ({ t, i })).sort((a, b) => group(a.t) - group(b.t) || a.i - b.i).map((x) => x.t);
  let next = 0;
  return list.map((t) => (kinds.has(t.number) ? (sorted[next++] as Task) : t));
}

// 等廠主的任務：開著、place.state 是 waiting，照 compareSince 排（等最久的在最上，不看等級）。
// 右欄清單、現況列、圖的標題都用它，筆數因此一定相同。
export function waitingTasks(tasks: Task[]): Task[] {
  return tasks.filter((t) => t.state === "open" && t.place?.state === "waiting").sort(compareSince);
}

// 這一條帶的每一框都沒有開著的任務。
export function bandIsEmpty(tasks: Task[], row: Row): boolean {
  return CELLS.filter((c) => c.row === row).every((c) => tasksInBox(tasks, c.box).length === 0);
}

// 框裡的卡片橫著排。一排幾張看 box-cards 的內寬（useCardsPerRow），畫前 perRow × rows 張，其餘收成「＋N 筆」。
// rows 是 0（不處理）不畫卡，只留「＋N 筆」（N 是全部），點它或框名才列出來。
function BoxCards({
  cell,
  tasks,
  now,
  flashing,
  kinds,
  relations,
  onPick,
}: {
  cell: Cell;
  tasks: Task[];
  now: string;
  flashing: ReadonlySet<number>;
  kinds: ReadonlyMap<number, BlockView>;
  relations: RelationsInput;
  onPick: (box: Box) => void;
}): ReactNode {
  const ref = useRef<HTMLDivElement>(null);
  const perRow = useCardsPerRow(ref);
  const shown = tasks.slice(0, perRow * cell.rows);
  const more = tasks.length - shown.length;
  return (
    <>
      {cell.rows === 0 ? null : (
        <div ref={ref} className="box-cards">
          {shown.map((t) => (
            <MapCard key={t.number} task={t} now={now} flash={flashing.has(t.number)} view={kinds.get(t.number)} relations={relations} />
          ))}
        </div>
      )}
      {more > 0 ? (
        <UnstyledButton type="button" data-nav="" className="more" onClick={() => onPick(cell.box)}>
          ＋<span className="tabular-nums">{more}</span> 筆
        </UnstyledButton>
      ) : null}
    </>
  );
}

function BoxView({
  cell,
  tasks,
  now,
  expanded,
  resting,
  flashing,
  kinds,
  relations,
  stays,
  onPick,
  onToggle,
}: {
  cell: Cell;
  tasks: Task[];
  now: string;
  expanded: boolean;
  resting: boolean;
  flashing: ReadonlySet<number>;
  kinds: ReadonlyMap<number, BlockView>;
  relations: RelationsInput;
  // 以這一站為來源、停在待裁決的任務。
  stays: Task[];
  onPick: (box: Box) => void;
  onToggle: () => void;
}): ReactNode {
  const hasNote = stays.length > 0;
  if (resting) {
    return (
      <div
        data-box={cell.box}
        data-resting=""
        {...(cell.box === "異常" ? { "data-anomaly": "" } : {})}
        className={`map-box idle${cell.owner ? " owner" : ""}${cell.box === "異常" ? " anomaly" : ""}`}
        style={{ "--col": cell.col, "--span": cell.span } as CSSProperties}
      >
        <UnstyledButton type="button" data-nav="" className="box-head" aria-label={`${cell.box}：0 筆`} onClick={() => onPick(cell.box)}>
          <span className="box-icon" aria-hidden="true">
            <Icon of={BoxIcon[cell.box]} />
          </span>
          <span className="box-name">{cell.box}</span>
        </UnstyledButton>
      </div>
    );
  }
  if (tasks.length === 0 && !hasNote) {
    return (
      <div
        data-box={cell.box}
        data-empty=""
        {...(cell.box === "異常" ? { "data-anomaly": "" } : {})}
        className={`map-box idle${cell.owner ? " owner" : ""}${cell.box === "異常" ? " anomaly" : ""}`}
        style={{ "--w": 0 } as CSSProperties}
      >
        <UnstyledButton type="button" data-nav="" className="box-head" aria-label={`${cell.box}：0 筆`} onClick={() => onPick(cell.box)}>
          <span className="box-icon" aria-hidden="true">
            <Icon of={BoxIcon[cell.box]} />
          </span>
          <span className="box-name">{cell.box}</span>
        </UnstyledButton>
      </div>
    );
  }
  const waits = tasks.filter((t) => t.place?.state === "waiting").length;
  const runs = tasks.filter((t) => t.place?.state === "running").length;
  const tone = waits > 0 ? "has-waiting" : runs > 0 ? "has-running" : "idle";
  // 有在等的任務，標題把待派工與在等分開寫；沒有就照舊。不知道與還沒讀的兩邊都不算。
  const counts = countsOf(new Map(tasks.filter((t) => kinds.has(t.number)).map((t) => [t.number, kinds.get(t.number) as BlockView])));
  const sub = counts.waiting > 0 ? `待派工 ${counts.free} ・在等 ${counts.waiting}` : waits > 0 ? `${waits} 筆等你` : `${tasks.length} 筆`;
  const anomaly = cell.box === "異常";
  return (
    <div
      data-box={cell.box}
      {...(expanded ? { "data-expanded": "" } : {})}
      {...(anomaly ? { "data-anomaly": "" } : {})}
      className={`map-box ${tone}${cell.owner ? " owner" : ""}${anomaly ? " anomaly" : ""}`}
      style={{ "--w": weightOf(Math.max(tasks.length, hasNote ? 1 : 0), expanded) } as CSSProperties}
    >
      <div className="box-top">
        <UnstyledButton type="button" data-nav="" className="box-head" aria-label={`${cell.box}：${tasks.length} 筆`} onClick={() => onPick(cell.box)}>
          <span className="box-icon" aria-hidden="true">
            <Icon of={BoxIcon[cell.box]} />
          </span>
          <span className="box-name">{cell.box}</span>
          <span className="box-count">{sub}</span>
        </UnstyledButton>
        {tasks.length === 0 ? null : (
          <UnstyledButton
            type="button"
            data-nav=""
            className="box-toggle"
            aria-label={`${expanded ? "縮回" : "展開"}${cell.box}`}
            aria-expanded={expanded}
            onClick={onToggle}
          >
            <Icon of={expanded ? BoxCollapse : BoxExpand} />
          </UnstyledButton>
        )}
      </div>
      <BoxCards cell={cell} tasks={tasks} now={now} flashing={flashing} kinds={kinds} relations={relations} onPick={onPick} />
      <StationNote tasks={stays} />
      {cell.note === undefined ? null : (
        <span className="box-note">
          {cell.noteIcon === "back" ? <Icon of={GoBack} size={12} /> : null}
          {cell.note}
        </span>
      )}
    </div>
  );
}

// 首頁的產線圖。三條帶、每條一排可換行的 flex，框寬由份數決定（layout.ts 的 weightOf）。
// 圖上每一筆任務是連到詳細頁的連結；框名與「＋N 筆」是按鈕，它們只換圖下面的清單。
// 圖底部：圖例，與連到已完成頁的「已完成 N 筆 →」。
// relations 沒給就當作還沒讀。
export function PipelineMap({
  tasks,
  now,
  onPick,
  relations = { phase: "loading" },
}: {
  tasks: Task[];
  now: string;
  onPick: (box: Box) => void;
  relations?: RelationsInput;
}): ReactNode {
  // 展開了哪幾框。只存在記憶體，重整就回到空；不寫 localStorage、不改網址。
  const [expandedSet, setExpandedSet] = useState<ReadonlySet<Box>>(new Set());
  // 與狀態五格同一份分類。
  const kinds = classifyQueued(tasks, relations);
  const flashing = useMoveFlash(tasks, kinds);
  const stays = stoppedHere(tasks);
  const open = tasks.filter((t) => t.state === "open" && t.place !== null);
  const waiting = waitingTasks(tasks).length;
  const closed = tasks.filter((t) => t.state === "closed").length;
  return (
    <section id="open" aria-label="產線圖" className="pipeline-map">
      <Heading title="產線圖" sub={`${open.length} 筆開著 · ${waiting} 筆等你`} help="產線圖" />
      <div className="map-frame">
        {BANDS.map((b) => {
          // 有「N 筆停在這裡」的框要畫出來，那一條帶就不是空的。
          const bandEmpty = bandIsEmpty(tasks, b.row) && !CELLS.some((c) => c.row === b.row && stays.has(c.box as Station));
          return (
            <section key={b.row} data-band={b.row} aria-label={b.name} className={`map-band ${b.row}`}>
              <div className="band-head">
                <h3 className="band-name">{b.name}</h3>
                <span className="band-sub">{b.sub}</span>
              </div>
              <div
                className="map-grid"
                {...(bandEmpty ? { "data-band-empty": "" } : {})}
                {...(CELLS.some((c) => c.row === b.row && expandedSet.has(c.box) && tasksInBox(tasks, c.box).length > 0)
                  ? { "data-has-expanded": "" }
                  : {})}
              >
                {CELLS.filter((c) => c.row === b.row).map((c) => {
                  const inBox = orderQueued(tasksInBox(tasks, c.box), kinds);
                  return (
                    <BoxView
                      key={c.box}
                      cell={c}
                      tasks={inBox}
                      now={now}
                      expanded={inBox.length > 0 && expandedSet.has(c.box)}
                      resting={bandEmpty}
                      flashing={flashing}
                      kinds={kinds}
                      relations={relations}
                      stays={stays.get(c.box as Station) ?? []}
                      onPick={onPick}
                      onToggle={() => setExpandedSet((s) => toggleExpanded(s, c.box))}
                    />
                  );
                })}
              </div>
            </section>
          );
        })}
        <div className="map-foot">
          <MapLegend />
          <a className="map-done" href="#/done">
            已完成 {closed} 筆
            <Icon of={GoTo} size={12} />
          </a>
        </div>
      </div>
    </section>
  );
}
