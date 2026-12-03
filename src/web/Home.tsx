import { Box, Divider, Stack, Text as MText, Title } from "@mantine/core";
import type { ReactNode } from "react";
import type { Console, Task } from "../shared/model.ts";
import { NewTask } from "./actions/NewTask.tsx";
import { DispatchButton } from "./dispatch/DispatchButton.tsx";
import { LineView } from "./line/LineView.tsx";
import { BlockedGraph } from "./relations/BlockedGraph.tsx";
import { relationOf, type RelationsState } from "./relations/useRelations.ts";
import { Waiting } from "./Waiting.tsx";

export const NO_CREDENTIAL = "沒有憑證，按鈕不會送出";

// 頂端：現在看的 repo，與沒有憑證的標記。每一頁都要有，由 Shell 放在內容區頂端。
export function Top({ info }: { info: Console }): ReactNode {
  return (
    <Box component="header" className="top">
      <MText>
        <span className="repo">{info.repo}</span>
        {info.has_credential ? null : (
          <MText span c="red" className="no-credential">
            　{NO_CREDENTIAL}
          </MText>
        )}
      </MText>
    </Box>
  );
}

// 首頁三區：等廠主、開著的、關掉的。
// relations 沒給就不畫關係區。
export function Home({ tasks, relations }: { tasks: Task[]; relations?: RelationsState }): ReactNode {
  const viewOf = (n: number) => (relations === undefined ? undefined : relationOf(relations, n));
  const blocked = relations === undefined ? undefined : Object.fromEntries(tasks.map((t) => [t.number, relationOf(relations, t.number)]));
  const open = tasks.filter((t) => t.state === "open");
  const closed = tasks.filter((t) => t.state === "closed");
  return (
    <Stack gap="md">
      <nav aria-label="規格">
        <a href="#/specs">規格</a>
      </nav>
      <NewTask />
      <DispatchButton />
      <Waiting tasks={tasks} />
      {blocked === undefined ? null : <BlockedGraph tasks={tasks} relations={blocked} />}
      <Divider />
      <Box component="section" id="open" className="open" aria-label="開著的">
        <Title order={2} size="h3" mb="sm">
          開著的
        </Title>
        {open.length === 0 ? <MText>沒有開著的任務</MText> : <Stack gap="md">{open.map((t) => <LineView key={t.number} task={t} relation={viewOf(t.number)} tasks={tasks} />)}</Stack>}
      </Box>
      <Divider />
      <Box component="section" id="closed" className="closed" aria-label="關掉的">
        <Title order={2} size="h3" mb="sm">
          關掉的
        </Title>
        {closed.length === 0 ? <MText>沒有關掉的任務</MText> : <Stack gap="md">{closed.map((t) => <LineView key={t.number} task={t} relation={viewOf(t.number)} tasks={tasks} />)}</Stack>}
      </Box>
    </Stack>
  );
}
