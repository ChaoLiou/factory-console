import type { ReactNode } from "react";
import type { Task } from "../../shared/model.ts";
import { Heading } from "../heading/Heading.tsx";
import type { LoadGap } from "../load/gaps.ts";
import { Icon } from "../icons/Icon.tsx";
import { SeverityMajor, Warn } from "../icons/index.ts";
import { tasksInBox, waitingTasks } from "../map/PipelineMap.tsx";
import { AgeBadge } from "../state/AgeBadge.tsx";
import { StateIcon } from "../state/StateIcon.tsx";
import { NO_DATA } from "./relationLine.ts";

// 現況五格，順序照設計稿 Main：等你決定、重大、工人跑中、排隊、異常。等你決定那一格最大、有框線。
// 每一格圖示加文字，不只靠顏色。
export function StatusRow({ tasks, now, gaps }: { tasks: Task[]; now: string; gaps: LoadGap[] }): ReactNode {
  const open = tasks.filter((t) => t.state === "open" && t.place !== null);
  const count = (s: "running" | "queued"): number => open.filter((t) => t.place?.state === s).length;
  const waiting = waitingTasks(tasks);
  const oldest = waiting[0];
  // 重大：開著而且 level 是 major。沒標籤、矛盾（null）與已關掉的不算。
  const major = tasks.filter((t) => t.state === "open" && t.severity.level === "major");
  const majorWaiting = major.filter((t) => t.place?.state === "waiting").length;
  return (
    <section id="waiting" aria-label="等廠主" className="map-stats">
      <Heading title="狀態" sub="進行中、待決定、待派工各幾筆" />
      <div className="map-stats-row">
        <span data-cell="waiting" className="stat-cell is-main">
          <StateIcon state="waiting" /> <span className="stat-num">{waiting.length} 筆</span>
          {oldest?.place ? <AgeBadge now={now} since={oldest.place.since} /> : null}
          {gaps.some((g) => g.key === "specs") ? <span className="count-warn">可能少算</span> : null}
        </span>
        <span data-cell="major" className="stat-cell is-major">
          <span className="cell-glyph">
            <Icon of={SeverityMajor} label="重大" />
          </span>{" "}
          <span className="stat-title">
            重大 <span className="stat-sub">{major.length} 筆 · 其中 {majorWaiting} 筆等你</span>
          </span>
        </span>
        <span data-cell="running" className="stat-cell">
          <StateIcon state="running" /> <span className="stat-num">{count("running")} 筆</span>
        </span>
        <span data-cell="queued" className="stat-cell">
          <StateIcon state="queued" /> <span className="stat-num">{count("queued")} 筆</span>
        </span>
        <span data-cell="anomaly" className="stat-cell is-anomaly">
          <span className="cell-glyph">
            <Icon of={Warn} label="異常" />
          </span>{" "}
          <span className="stat-title">
            異常 <span className="stat-num">{tasksInBox(tasks, "異常").length} 筆</span>
            <span className="stat-sub">{NO_DATA}</span>
          </span>
        </span>
      </div>
    </section>
  );
}
