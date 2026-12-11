import { Text } from "@mantine/core";
import type { ReactNode } from "react";
import type { Task } from "../../shared/model.ts";
import { waitingTasks } from "../map/PipelineMap.tsx";
import { ClaudeCard } from "./ClaudeCard.tsx";
import { MachineCard } from "./MachineCard.tsx";
import { QuotaCard } from "./QuotaCard.tsx";
import { StatusCard } from "./StatusCard.tsx";
import { statusLine } from "./statusLine.ts";
import type { ReportsFetcher } from "./reports/api.ts";
import { ReportsSection } from "./reports/ReportsSection.tsx";
import type { UsageState } from "./useUsage.ts";
import type { fetchWhere } from "./where/api.ts";
import type { fetchWeekly } from "./weekly/api.ts";
import { WeeklySection } from "./weekly/WeeklySection.tsx";
import { WhereSection } from "./where/WhereSection.tsx";
import { WorkersCard } from "./WorkersCard.tsx";

// tasks 是 null：任務清單讀不到。四塊各自讀、各自失敗；整條讀不到又沒有上一次的結果，四塊都寫讀取失敗。
// 第三區（用在哪裡）自己讀、自己失敗，第一區讀不到也照樣掛在下面。active 與 tick 是首頁同一條重讀的。
export function UsagePage({
  state,
  tasks,
  active = false,
  tick = null,
  whereFetcher,
  reportsFetcher,
  weeklyFetcher,
  repo = "",
}: {
  state: UsageState;
  tasks: Task[] | null;
  active?: boolean;
  tick?: unknown;
  whereFetcher?: typeof fetchWhere;
  reportsFetcher?: ReportsFetcher;
  weeklyFetcher?: typeof fetchWeekly;
  repo?: string;
}): ReactNode {
  const { usage, stale } = state;
  const weekly = <WeeklySection active={active} tick={tick} repo={repo} {...(weeklyFetcher ? { fetcher: weeklyFetcher } : {})} />;
  const where = <WhereSection active={active} tick={tick} tasks={tasks} {...(whereFetcher ? { fetcher: whereFetcher } : {})} />;
  const reports = <ReportsSection active={active} tick={tick} {...(reportsFetcher ? { fetcher: reportsFetcher } : {})} />;
  if (usage === null) {
    return (
      <section aria-label="用量" className="usage-page">
        {weekly}
        <Text fz="sm">{stale ? "用量讀取失敗" : "讀取中"}</Text>
        {where}
        {reports}
      </section>
    );
  }
  const line = statusLine({
    cooldown: usage.cooldown,
    workers: usage.workers,
    waitingCount: tasks === null ? null : waitingTasks(tasks).length,
  });
  return (
    <section aria-label="用量" className="usage-page">
      {weekly}
      <StatusCard line={line} stale={stale} />
      <div className="usage-grid">
        <WorkersCard workers={usage.workers} tasks={tasks ?? []} stale={stale} />
        <QuotaCard quota={usage.quota} stale={stale} />
        <ClaudeCard claude={usage.claude} stale={stale} />
        <MachineCard machine={usage.machine} stale={stale} />
      </div>
      {where}
      {reports}
    </section>
  );
}
