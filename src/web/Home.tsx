import { Stack, Text as MText, UnstyledButton } from "@mantine/core";
import { useState, type ReactNode } from "react";
import type { Box as MapBox, Task } from "../shared/model.ts";
import type { LoadGap } from "./load/gaps.ts";
import { LoadGapBanner } from "./load/LoadGapBanner.tsx";
import { PipelineMap, tasksInBox } from "./map/PipelineMap.tsx";
import { StationList } from "./map/StationList.tsx";
import { StatusRow } from "./standing/StatusRow.tsx";
import { WaitingList } from "./standing/WaitingList.tsx";

export const NO_CREDENTIAL = "沒有憑證，按鈕不會送出";

const CLOSED = "關掉的";

// 首頁：一張產品產線圖，任務放在框裡。「開新任務」與「跑派工」在頂端那一條，不在這裡。
// now 是 server 給的現在；沒給就算不出等了多久（AgeBadge 寫「不知道等多久」）。
// gaps 是規格檔案、動作紀錄讀失敗的那幾類；有的話最上面多一條標示。
export function Home({ tasks, now = "", gaps = [] }: { tasks: Task[]; now?: string; gaps?: LoadGap[] }): ReactNode {
  // 圖下面列出哪一框。再點一次收起來。
  const [shown, setShown] = useState<MapBox | typeof CLOSED | null>(null);
  const toggle = (what: MapBox | typeof CLOSED): void => setShown((cur) => (cur === what ? null : what));

  const closed = tasks.filter((t) => t.state === "closed");

  return (
    <Stack gap="md">
      <LoadGapBanner gaps={gaps} />
      <StatusRow tasks={tasks} now={now} gaps={gaps} />
      <div className="standing-grid">
        <PipelineMap tasks={tasks} now={now} onPick={toggle} />
        <WaitingList tasks={tasks} now={now} />
      </div>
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
