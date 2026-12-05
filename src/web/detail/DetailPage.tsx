import { Badge, Card, Group, Text as MText } from "@mantine/core";
import type { ReactNode } from "react";
import type { Station, Task } from "../../shared/model.ts";
import { reloadPage } from "../actions/common.tsx";
import { Heading } from "../heading/Heading.tsx";
import { Blocked } from "../relations/Blocked.tsx";
import { Children } from "../relations/Children.tsx";
import { MentionedBy } from "../relations/MentionedBy.tsx";
import { ParentLink } from "../relations/ParentLink.tsx";
import { RelationNotice } from "../relations/RelationNotice.tsx";
import type { RelationView } from "../relations/useRelations.ts";
import { AgeBadge } from "../state/AgeBadge.tsx";
import { StateIcon } from "../state/StateIcon.tsx";
import { ContainerSlot } from "./ContainerSlot.tsx";
import { FactoryPanel } from "./FactoryPanel.tsx";
import { Now, STATE_TEXT, type SpecState } from "./Now.tsx";
import { PullCard } from "./PullCard.tsx";
import { StationTabs } from "./StationTabs.tsx";
import type { GlossaryState } from "./useGlossary.ts";
import { Walked } from "./Walked.tsx";

function Top({ task, now }: { task: Task; now: string }): ReactNode {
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

// 詳細頁：整頁，不是側欄。由上到下九個區塊，按鈕只在「現在」。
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
}: {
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
  const back = (
    <section data-block="back" aria-label="回產線">
      <a href="#/">回產線</a>
    </section>
  );
  if (task === undefined) {
    return (
      <article className="detail" data-detail="not-found">
        {back}
        <MText role="alert">找不到 #{number ?? raw ?? ""}</MText>
      </article>
    );
  }
  return (
    <article className="detail" data-detail={task.number}>
      {back}
      <Top task={task} now={now} />
      <Now task={task} spec={spec} onSpecDone={onSpecDone} />
      <FactoryPanel task={task} glossary={glossary} />
      <Walked line={task.line} />
      <StationTabs task={task} {...(initialStation ? { initial: initialStation } : {})} />
      <PullCard pulls={task.pulls} />
      <Relations relation={relation} tasks={tasks} />
      <ContainerSlot task={task} />
    </article>
  );
}
