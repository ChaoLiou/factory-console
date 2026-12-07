import { Box, Stack, Text as MText, UnstyledButton } from "@mantine/core";
import { useState, type ReactNode } from "react";
import type { Box as MapBox, Console, Task } from "../shared/model.ts";
import { NewTask } from "./actions/NewTask.tsx";
import { DispatchButton } from "./dispatch/DispatchButton.tsx";
import { Heading } from "./heading/Heading.tsx";
import type { LoadGap } from "./load/gaps.ts";
import { LoadGapBanner } from "./load/LoadGapBanner.tsx";
import { PipelineMap, sortInBox, tasksInBox } from "./map/PipelineMap.tsx";
import { StationList } from "./map/StationList.tsx";
import { AgeBadge } from "./state/AgeBadge.tsx";
import { StateIcon } from "./state/StateIcon.tsx";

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

const CLOSED = "關掉的";

// 首頁：一張產品產線圖，任務放在框裡。按鈕只有「開新任務」與「跑一輪派工」。
// now 是 server 給的現在；沒給就算不出等了多久（AgeBadge 寫「不知道等多久」）。
// gaps 是規格檔案、動作紀錄讀失敗的那幾類；有的話最上面多一條標示。
export function Home({ tasks, now = "", gaps = [] }: { tasks: Task[]; now?: string; gaps?: LoadGap[] }): ReactNode {
  // 圖下面列出哪一框。再點一次收起來。
  const [shown, setShown] = useState<MapBox | typeof CLOSED | null>(null);
  const toggle = (what: MapBox | typeof CLOSED): void => setShown((cur) => (cur === what ? null : what));

  const open = tasks.filter((t) => t.state === "open" && t.place !== null);
  const closed = tasks.filter((t) => t.state === "closed");
  const count = (s: "running" | "waiting" | "queued"): number => open.filter((t) => t.place?.state === s).length;
  const oldest = open.filter((t) => t.place?.state === "waiting").sort(sortInBox)[0];

  return (
    <Stack gap="md">
      <LoadGapBanner gaps={gaps} />
      <nav aria-label="規格">
        <a href="#/specs">規格</a>
      </nav>
      <NewTask />
      <DispatchButton />
      <section id="waiting" aria-label="等廠主" className="map-stats">
        <Heading title="現況" sub="工人跑中、等廠主、排隊各幾筆" />
        <div className="map-stats-row">
          <span>
            <StateIcon state="waiting" /> {count("waiting")} 筆
            {oldest?.place ? <AgeBadge now={now} since={oldest.place.since} /> : null}
            {gaps.some((g) => g.key === "specs") ? <span className="count-warn">可能少算</span> : null}
          </span>
          <span>
            <StateIcon state="running" /> {count("running")} 筆
          </span>
          <span>
            <StateIcon state="queued" /> {count("queued")} 筆
          </span>
        </div>
      </section>
      <PipelineMap tasks={tasks} now={now} onPick={toggle} />
      {shown === null || shown === CLOSED ? null : <StationList name={shown} tasks={tasksInBox(tasks, shown)} now={now} />}
      <section id="closed" aria-label={CLOSED} className="map-closed">
        {closed.length === 0 ? (
          <MText>沒有關掉的任務</MText>
        ) : (
          <UnstyledButton type="button" data-nav="" className="closed-toggle" aria-expanded={shown === CLOSED} onClick={() => toggle(CLOSED)}>
            關掉的 {closed.length} 筆
          </UnstyledButton>
        )}
      </section>
      {shown === CLOSED ? <StationList name={CLOSED} tasks={closed} now={now} /> : null}
    </Stack>
  );
}
