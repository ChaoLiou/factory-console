import type { ReactNode } from "react";
import type { Task } from "../../shared/model.ts";
import { Heading } from "../heading/Heading.tsx";
import type { LoadGap } from "../load/gaps.ts";
import { tasksInBox, waitingTasks } from "../map/PipelineMap.tsx";
import { AgeBadge } from "../state/AgeBadge.tsx";
import { StateIcon } from "../state/StateIcon.tsx";

// 現況列：等你決定、跑中、排隊、異常。等你決定那一格最大、有框線。
// 每一格圖示加文字，不只靠顏色。
export function StatusRow({ tasks, now, gaps }: { tasks: Task[]; now: string; gaps: LoadGap[] }): ReactNode {
  const open = tasks.filter((t) => t.state === "open" && t.place !== null);
  const count = (s: "running" | "queued"): number => open.filter((t) => t.place?.state === s).length;
  const waiting = waitingTasks(tasks);
  const oldest = waiting[0];
  return (
    <section id="waiting" aria-label="等廠主" className="map-stats">
      <Heading title="現況" sub="工人跑中、等廠主、排隊各幾筆" />
      <div className="map-stats-row">
        <span data-cell="waiting" className="stat-cell is-main">
          <StateIcon state="waiting" /> <span className="stat-num">{waiting.length} 筆</span>
          {oldest?.place ? <AgeBadge now={now} since={oldest.place.since} /> : null}
          {gaps.some((g) => g.key === "specs") ? <span className="count-warn">可能少算</span> : null}
        </span>
        <span data-cell="running" className="stat-cell">
          <StateIcon state="running" /> <span className="stat-num">{count("running")} 筆</span>
        </span>
        <span data-cell="queued" className="stat-cell">
          <StateIcon state="queued" /> <span className="stat-num">{count("queued")} 筆</span>
        </span>
        <span data-cell="anomaly" className="stat-cell">
          <span className="cell-glyph" aria-hidden="true">
            ⚠
          </span>{" "}
          異常 <span className="stat-num">{tasksInBox(tasks, "異常").length} 筆</span>
        </span>
      </div>
    </section>
  );
}
