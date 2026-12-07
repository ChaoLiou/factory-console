import { Badge, Card, Group, Text as MText } from "@mantine/core";
import type { ReactNode } from "react";
import type { Box, Station, Task } from "../../shared/model.ts";
import { reloadPage } from "../actions/common.tsx";
import { GateContainerAlert } from "../gate/GateContainerAlert.tsx";
import { SEVERITY } from "../../shared/severity.ts";
import { Heading } from "../heading/Heading.tsx";
import { SeverityBadge } from "../severity/SeverityBadge.tsx";
import { RelatedColumn } from "../related/RelatedColumn.tsx";
import { Blocked } from "../relations/Blocked.tsx";
import { Children } from "../relations/Children.tsx";
import { MentionedBy } from "../relations/MentionedBy.tsx";
import { ParentLink } from "../relations/ParentLink.tsx";
import { RelationNotice } from "../relations/RelationNotice.tsx";
import type { RelationView } from "../relations/useRelations.ts";
import { AgeBadge } from "../state/AgeBadge.tsx";
import { StateIcon } from "../state/StateIcon.tsx";
import { ContainerSlot } from "./ContainerSlot.tsx";
import { DecisionLayout } from "./DecisionLayout.tsx";
import { FactoryPanel } from "./FactoryPanel.tsx";
import { Now, STATE_TEXT, type SpecState } from "./Now.tsx";
import { JumpBar, type JumpItem } from "./JumpBar.tsx";
import { PullCard } from "./PullCard.tsx";
import { StationTabs } from "./StationTabs.tsx";
import { TaskBody } from "./TaskBody.tsx";
import { TaskSummary } from "./TaskSummary.tsx";
import { Timeline } from "./Timeline.tsx";
import type { GlossaryState } from "./useGlossary.ts";
import { Walked } from "./Walked.tsx";

export function Top({ task, now }: { task: Task; now: string }): ReactNode {
  const place = task.place;
  return (
    <section data-block="top" aria-label="頂端" className="detail-top">
      {place === null ? null : <StateIcon state={place.state} large />}
      <div>
        <Heading
          title={`#${task.number}　${task.title}`}
          sub={place === null ? "已關掉" : `${place.box} · ${STATE_TEXT[place.state]}`}
        />
        <Group gap="xs" my="xs" className="labels">
          {task.status_labels.map((l) => (
            <Badge key={l} className="label status" variant="light" color="blue" tt="none">{l}</Badge>
          ))}
          {task.kind_labels.map((l) => (
            <Badge key={l} className="label kind" variant="outline" color="grape" tt="none">{l}</Badge>
          ))}
          {place?.state === "waiting" ? <AgeBadge now={now} since={place.since} /> : null}
        </Group>
        <Group gap="xs" my="xs" className="severity-line">
          <SeverityBadge severity={task.severity} />
          {task.severity.level === null ? (
            task.severity.conflict ? (
              <MText span size="sm">
                等級標籤互相矛盾：{task.severity.labels.join("、")}
              </MText>
            ) : (
              <MText span size="sm">還沒有人標等級</MText>
            )
          ) : (
            <MText span size="sm">
              {SEVERITY[task.severity.level].scope} · {SEVERITY[task.severity.level].reversibility}
            </MText>
          )}
        </Group>
      </div>
    </section>
  );
}

function Relations({ relation, tasks }: { relation: RelationView | undefined; tasks: Task[] }): ReactNode {
  return (
    <section data-block="relations" aria-label="關係">
      <Heading title="關係" sub="父子、擋住與被提到" />
      <Card withBorder className="relations">
        {relation === undefined ? (
          <MText>關係還沒讀</MText>
        ) : (
          <>
            <RelationNotice relation={relation} />
            {relation.status === "ok" ? (
              <>
                <ParentLink parent={relation.parent} />
                <Blocked blockedBy={relation.blocked_by} tasks={tasks} />
                <Children children={relation.children} tasks={tasks} />
                <MentionedBy mentionedBy={relation.mentioned_by} />
              </>
            ) : null}
          </>
        )}
      </Card>
    </section>
  );
}

const DECISION_BOXES: Box[] = ["規格關卡", "審查關卡", "驗證關卡", "補資訊", "待決定"];

// 跳轉的目標都是主欄區塊的外框 id（前綴 detail-，不跟首頁的錨點撞名）。
const JUMPS: JumpItem[] = [
  { id: "detail-now", label: "現在" },
  { id: "detail-walked", label: "走過的路" },
  { id: "detail-stations", label: "各站做過的事" },
  { id: "detail-pull", label: "PR" },
  { id: "detail-container", label: "容器" },
];

// 詳細頁：整頁，不是側欄。頂端加跳轉，下面兩欄：主欄五塊，側欄兩塊。按鈕只在「現在」。
export function DetailPage({
  number,
  raw,
  tasks,
  now,
  relation,
  spec = { phase: "idle" },
  onSpecDone = reloadPage,
  initialStation,
  glossary = { phase: "idle" },
  repo = "",
}: {
  // Console.repo。左欄「讀不到的卡」的 GitHub 連結用。
  repo?: string;
  glossary?: GlossaryState;
  // 路由給的編號。不是正整數就是 null。
  number: number | null;
  raw?: string;
  tasks: Task[];
  now: string;
  relation?: RelationView;
  spec?: SpecState;
  onSpecDone?: () => void;
  initialStation?: Station;
}): ReactNode {
  const task = number === null ? undefined : tasks.find((t) => t.number === number);
  if (task === undefined) {
    return (
      <article className="detail" data-detail="not-found">
        <MText role="alert">找不到 #{number ?? raw ?? ""}</MText>
      </article>
    );
  }
  const nowBlock = (
    <div id="detail-now">
      <Now task={task} spec={spec} onSpecDone={onSpecDone} />
    </div>
  );
  if (task.place !== null && DECISION_BOXES.includes(task.place.box)) {
    return (
      <article className="detail" data-detail={task.number}>
        <Top task={task} now={now} />
        <JumpBar items={JUMPS} />
        <DecisionLayout
          left={<RelatedColumn task={task} relation={relation} tasks={tasks} repo={repo} />}
          middle={
            <>
              <div id="detail-walked">
                <Walked line={task.line} />
              </div>
              <div id="detail-timeline">
                <Timeline task={task} />
              </div>
              <div id="detail-stations">
                <StationTabs task={task} {...(initialStation ? { initial: initialStation } : {})} />
              </div>
              <div id="detail-pull">
                <PullCard pulls={task.pulls} />
              </div>
              <div id="detail-body">
                <TaskBody body={task.body} />
              </div>
              <div id="detail-container">
                <ContainerSlot task={task} />
              </div>
              <TaskSummary task={task} />
              <Relations relation={relation} tasks={tasks} />
              <FactoryPanel task={task} glossary={glossary} />
            </>
          }
          right={nowBlock}
          alert={<GateContainerAlert task={task} />}
        />
      </article>
    );
  }
  return (
    <article className="detail" data-detail={task.number}>
      <Top task={task} now={now} />
      <JumpBar items={JUMPS} />
      <div className="detail-columns">
        <div className="detail-main" data-column="main">
          {nowBlock}
          <div id="detail-walked">
            <Walked line={task.line} />
          </div>
          <div id="detail-timeline">
            <Timeline task={task} />
          </div>
          <div id="detail-stations">
            <StationTabs task={task} {...(initialStation ? { initial: initialStation } : {})} />
          </div>
          <div id="detail-pull">
            <PullCard pulls={task.pulls} />
          </div>
          <div id="detail-body">
            <TaskBody body={task.body} />
          </div>
          <div id="detail-container">
            <ContainerSlot task={task} />
          </div>
        </div>
        <div className="detail-side" data-column="side">
          <TaskSummary task={task} />
          <Relations relation={relation} tasks={tasks} />
          <FactoryPanel task={task} glossary={glossary} />
        </div>
      </div>
    </article>
  );
}
