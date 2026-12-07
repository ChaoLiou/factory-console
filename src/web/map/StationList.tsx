import type { ReactNode } from "react";
import type { Task } from "../../shared/model.ts";
import { Heading } from "../heading/Heading.tsx";
import { SeverityBadge } from "../severity/SeverityBadge.tsx";
import { AgeBadge } from "../state/AgeBadge.tsx";
import { StateIcon } from "../state/StateIcon.tsx";

// 一筆任務就是一個連到詳細頁的連結。沒有別的按鈕。
// 關掉的任務沒有 place，不畫狀態圖示，寫「已關掉」。
export function TaskLink({
  task,
  now,
  showTitle = true,
  compact = false,
}: {
  task: Task;
  now: string;
  showTitle?: boolean;
  // 產線圖框裡的任務列一律 compact：不畫狀態字，狀態字在 aria-label 與 title。
  compact?: boolean;
}): ReactNode {
  const place = task.place;
  return (
    <a
      className={`task-link${place === null ? " closed" : ` ${place.state}`}${compact ? " compact" : ""}`}
      href={`#/task/${task.number}`}
      title={`#${task.number} ${task.title}`}
    >
      {place === null ? (
        <span className="state-text">已關掉</span>
      ) : (
        <StateIcon state={place.state} compact={compact} />
      )}
      <span className="task-no">#{task.number}</span>
      {showTitle ? <span className="task-title">{task.title}</span> : null}
      <SeverityBadge severity={task.severity} />
      {place?.state === "waiting" ? <AgeBadge now={now} since={place.since} /> : null}
    </a>
  );
}

// 圖下面的清單：列出一框（或關掉的）全部任務，順序照傳進來的。
export function StationList({ name, tasks, now }: { name: string; tasks: Task[]; now: string }): ReactNode {
  return (
    <section data-list={name} aria-label="這一站" className="station-list">
      <Heading title={name} sub={`${tasks.length} 筆 · 點一筆打開整頁`} />
      <div className="station-list-grid">
        {tasks.map((t) => (
          <TaskLink key={t.number} task={t} now={now} />
        ))}
      </div>
    </section>
  );
}
