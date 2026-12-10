import { Stack } from "@mantine/core";
import { useState, type ReactNode } from "react";
import type { Box as MapBox, Quota, Task } from "../shared/model.ts";
import { QuotaBanner } from "./quota/QuotaBanner.tsx";
import type { LoadGap } from "./load/gaps.ts";
import { LoadGapBanner } from "./load/LoadGapBanner.tsx";
import { PipelineMap, tasksInBox } from "./map/PipelineMap.tsx";
import { StationList } from "./map/StationList.tsx";
import type { PollStamp } from "./poll/stamps.ts";
import type { RelationsState } from "./relations/useRelations.ts";
import { StatusRow } from "./standing/StatusRow.tsx";
import { WaitingList } from "./standing/WaitingList.tsx";

export const NO_CREDENTIAL = "沒有憑證，按鈕不會送出";

// 首頁：一張產品產線圖，任務放在框裡。「開新任務」與「跑派工」在頂端那一條，不在這裡。
// 已完成的任務不在首頁列出；圖底部有「已完成 N 筆 →」連到已完成頁。
// now 是 server 給的現在；沒給就算不出等了多久（AgeBadge 寫「不知道等多久」）。
// pollAt 是最後一次輪詢成功的時間（poll.lastOk）；它一變，狀態那一列才重讀站內時間。
// gaps 是規格檔案、動作紀錄讀失敗的那幾類；有的話最上面多一條標示。
// relations 給右欄每張卡的關聯那一行；沒給或讀不到，那一行寫「還沒有資料」。
export function Home({
  tasks,
  now = "",
  pollAt = null,
  gaps = [],
  relations,
  quota = null,
}: {
  quota?: Quota | null;
  tasks: Task[];
  now?: string;
  pollAt?: PollStamp | null;
  gaps?: LoadGap[];
  relations?: RelationsState;
}): ReactNode {
  // 圖下面列出哪一框。再點一次收起來。
  const [shown, setShown] = useState<MapBox | null>(null);
  const toggle = (what: MapBox): void => setShown((cur) => (cur === what ? null : what));

  return (
    <Stack gap="md">
      <QuotaBanner quota={quota} readAt={pollAt} />
      <LoadGapBanner gaps={gaps} />
      <StatusRow tasks={tasks} now={now} pollAt={pollAt} gaps={gaps} {...(relations === undefined ? {} : { relations })} />
      <div className="standing-grid">
        <PipelineMap tasks={tasks} now={now} onPick={toggle} {...(relations === undefined ? {} : { relations })} />
        <WaitingList tasks={tasks} now={now} relations={relations} />
      </div>
      {shown === null ? null : <StationList name={shown} tasks={tasksInBox(tasks, shown)} now={now} />}
    </Stack>
  );
}
