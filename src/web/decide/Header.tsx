import { Badge, Group } from "@mantine/core";
import type { ReactNode } from "react";
import type { Handling } from "../../shared/handling.ts";
import type { Task } from "../../shared/model.ts";
import { HANDLING_NAME, TaskHandlingNote } from "../state/AutoMark.tsx";
import { STATE_TEXT } from "../detail/Now.tsx";
import { Walked } from "../detail/Walked.tsx";
import { Heading } from "../heading/Heading.tsx";
import { GoTo } from "../icons/index.ts";
import { Icon } from "../icons/Icon.tsx";
import { TitleLine } from "../relations/TitleLine.tsx";
import { SeverityBadge } from "../severity/SeverityBadge.tsx";
import { AgeBadge } from "../state/AgeBadge.tsx";
import { StateIcon } from "../state/StateIcon.tsx";

export const NO_DATA = "還沒有資料";

// 決定頁頂端一塊。每個欄位的來源見 design 6.4。pager 放右邊。
export function Header({
  task,
  now,
  pager = null,
  handling = "owner",
}: {
  task: Task;
  now: string;
  pager?: ReactNode;
  handling?: Handling;
}): ReactNode {
  const place = task.place;
  return (
    <section data-block="decide-header" aria-label="頂端" className="decide-header">
      <div className="decide-header-main">
        {place === null ? null : <StateIcon state={place.state} large />}
        <div className="decide-header-title">
          <Heading
            title={<TitleLine number={task.number} title={task.title} />}
            sub={place === null ? NO_DATA : `${place.box} · ${STATE_TEXT[place.state]}`}
            help="決定頁頭"
          />
          <Group gap="xs" my="xs" className="labels">
            {task.status_labels.map((l) => (
              <Badge key={l} className="label status" variant="light" color="blue" tt="none">{l}</Badge>
            ))}
            {task.kind_labels.map((l) => (
              <Badge key={l} className="label kind" variant="outline" color="grape" tt="none">{l}</Badge>
            ))}
            <span className="handling-kind" data-handling-kind={handling}>{HANDLING_NAME[handling]}</span>
            <TaskHandlingNote task={task} handling={handling} />
            <SeverityBadge severity={task.severity} />
            {place === null ? <span className="age-badge age-gray">{NO_DATA}</span> : <AgeBadge now={now} since={place.since} />}
          </Group>
        </div>
        <div className="decide-header-side">
          {pager}
          <a href={`#/task/${task.number}`} className="decide-history-link">
            任務詳情 <Icon of={GoTo} size={14} />
          </a>
        </div>
      </div>
      <Walked line={task.line} />
    </section>
  );
}
