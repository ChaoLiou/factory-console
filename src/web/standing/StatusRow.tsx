import type { ReactNode } from "react";
import type { Task } from "../../shared/model.ts";
import type { RelationsInput } from "../../shared/waiting-on.ts";
import { Heading } from "../heading/Heading.tsx";
import { HelpButton } from "../help/HelpButton.tsx";
import type { LoadGap } from "../load/gaps.ts";
import { Icon } from "../icons/Icon.tsx";
import { SeverityMajor, Warn } from "../icons/index.ts";
import type { PollStamp } from "../poll/stamps.ts";
import { StateIcon } from "../state/StateIcon.tsx";
import { type CellKey, computeCells, type SubPart } from "./cells.ts";
import { useStationRuns } from "./useStationRuns.ts";

// 現況五格，順序照設計稿 Main：待決定、重大、進行中、待派工、異常。待決定那一格最大、有框線。
// 每一格兩行：標題、副標。每一格圖示加文字，不只靠顏色。
// 副標可點的是 <a href>：只改 hash，不送請求。標題與副標的字都來自 cells.ts。
function glyph(key: CellKey): ReactNode {
  switch (key) {
    case "waiting":
    case "running":
    case "queued":
      return <StateIcon state={key} />;
    case "major":
      return (
        <span className="cell-glyph">
          <Icon of={SeverityMajor} label="重大" />
        </span>
      );
    case "anomaly":
      return (
        <span className="cell-glyph">
          <Icon of={Warn} label="異常" />
        </span>
      );
  }
}

const CLASS: Record<CellKey, string> = {
  waiting: "stat-cell is-main",
  major: "stat-cell is-major",
  running: "stat-cell",
  queued: "stat-cell",
  anomaly: "stat-cell is-anomaly",
};

function Sub({ part }: { part: SubPart }): ReactNode {
  return part.href === null ? (
    <span className="stat-sub is-plain">{part.text}</span>
  ) : (
    <a className={part.text.startsWith("⚠") ? "stat-sub is-link is-alert" : "stat-sub is-link"} href={part.href}>
      {part.text}
    </a>
  );
}

export function StatusRow({
  tasks,
  now,
  pollAt = null,
  gaps,
  relations = { phase: "loading" },
}: {
  tasks: Task[];
  now: string;
  pollAt?: PollStamp | null;
  gaps: LoadGap[];
  relations?: RelationsInput;
}): ReactNode {
  const runs = useStationRuns(pollAt);
  const cells = computeCells(tasks, now, runs, relations);
  const lessSpecs = gaps.some((g) => g.key === "specs");
  return (
    <section id="waiting" aria-label="待決定" className="map-stats">
      <Heading title="狀態" sub="進行中、待決定、待派工各幾筆" help="狀態" />
      <div className="map-stats-row">
        {cells.map((c) => (
          <span key={c.key} data-cell={c.key} className={c.sub.length === 0 ? `${CLASS[c.key]} is-nosub` : CLASS[c.key]}>
            <span className="stat-head">
              {glyph(c.key)} <span className="stat-num">{c.title}</span>
              {c.key === "waiting" && lessSpecs ? <span className="count-warn">可能少算</span> : null}
              {c.key === "anomaly" ? <HelpButton block="狀態" /> : null}
            </span>
            <span className="stat-subline">
              {c.sub.map((p, i) => (
                <Sub key={i} part={p} />
              ))}
            </span>
          </span>
        ))}
      </div>
    </section>
  );
}
