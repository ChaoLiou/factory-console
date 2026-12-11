import { Text } from "@mantine/core";
import type { ReactNode } from "react";
import type { Task } from "../../shared/model.ts";
import type { ReportsFetcher } from "./reports/api.ts";
import { ReportsSection } from "./reports/ReportsSection.tsx";
import type { TimelineFetcher } from "./timeline/api.ts";
import { TimelineSection } from "./timeline/TimelineSection.tsx";
import type { fetchWhere } from "./where/api.ts";
import type { fetchWeekly } from "./weekly/api.ts";
import { WeeklySection } from "./weekly/WeeklySection.tsx";
import { WhereSection } from "./where/WhereSection.tsx";

// 即時用量搬到右上角的選單，這一頁只留一行空狀態與第三區（用在哪裡）。
// 第三區自己讀、自己失敗。active 與 tick 是首頁同一條重讀的。這一頁不讀 /api/usage。
export function UsagePage({
  tasks,
  active = false,
  tick = null,
  whereFetcher,
  timelineFetcher,
  reportsFetcher,
  weeklyFetcher,
  repo = "",
}: {
  tasks: Task[] | null;
  active?: boolean;
  tick?: unknown;
  whereFetcher?: typeof fetchWhere;
  timelineFetcher?: TimelineFetcher;
  reportsFetcher?: ReportsFetcher;
  weeklyFetcher?: typeof fetchWeekly;
  repo?: string;
}): ReactNode {
  const weekly = <WeeklySection active={active} tick={tick} repo={repo} {...(weeklyFetcher ? { fetcher: weeklyFetcher } : {})} />;
  return (
    <section aria-label="用量" className="usage-page">
      {weekly}
      <Text fz="sm">沒有內容。即時用量在右上角的選單</Text>
      <TimelineSection active={active} tick={tick} tasks={tasks} {...(timelineFetcher ? { fetcher: timelineFetcher } : {})} />
      <WhereSection active={active} tick={tick} tasks={tasks} {...(whereFetcher ? { fetcher: whereFetcher } : {})} />
      <ReportsSection active={active} tick={tick} {...(reportsFetcher ? { fetcher: reportsFetcher } : {})} />
    </section>
  );
}
