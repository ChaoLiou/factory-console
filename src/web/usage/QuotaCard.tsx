import { Card, Progress, Text } from "@mantine/core";
import type { ReactNode } from "react";
import type { QuotaLine, UsageResponse } from "../../shared/model.ts";
import { hhmm } from "./format.ts";

// asOf：只有 GraphQL 那一條畫「截至」與「資料過舊」。REST 沒有 as_of。
function Line({ name, line, asOf = false }: { name: string; line: QuotaLine; asOf?: boolean }): ReactNode {
  if (line.state === "none") {
    return (
      <div>
        <Text fz="sm" fw={500}>
          {name}
        </Text>
        <Text fz={13} c="dimmed">
          還沒有資料
        </Text>
      </div>
    );
  }
  if (line.state === "failed") {
    return (
      <div>
        <Text fz="sm" fw={500}>
          {name}
        </Text>
        <Text fz={13} c="red.6">
          額度讀取失敗
        </Text>
      </div>
    );
  }
  const out = line.remaining <= 0;
  const low = !out && line.remaining < 500;
  const color = out ? "red" : low ? "yellow" : "blue";
  const pct = line.limit > 0 ? Math.min(100, Math.max(0, (line.remaining / line.limit) * 100)) : 0;
  return (
    <div>
      <Text fz="sm" fw={500}>
        {name}
      </Text>
      <Progress value={pct} color={color} aria-label={`${name} 剩餘量`} />
      <Text fz="sm" className="tabular-nums">
        剩 {line.remaining} / {line.limit}，{hhmm(line.reset_at)} 重置
      </Text>
      {out ? (
        <Text fz={13} c="red.6">
          已用完
        </Text>
      ) : low ? (
        <Text fz={13} c="yellow.8">
          低於 500
        </Text>
      ) : null}
      {asOf && line.as_of ? (
        <Text fz={13} c="dimmed" className="tabular-nums quota-as-of">
          截至 {hhmm(line.as_of)}
        </Text>
      ) : null}
      {asOf && line.stale ? (
        <Text fz={13} fw={500} c="yellow.8" className="quota-stale">
          資料過舊
        </Text>
      ) : null}
    </div>
  );
}

// REST 與 GraphQL 各一條，互相獨立。沒有按鈕。
export function QuotaCard({ quota, stale }: { quota: UsageResponse["quota"]; stale: boolean }): ReactNode {
  return (
    <Card withBorder padding="md" aria-label="GitHub 額度">
      <Text fz="xs" fw={500} c="dimmed">
        GitHub 額度
      </Text>
      <Line name="REST" line={quota.rest} />
      <Line name="GraphQL" line={quota.graphql} asOf />
      {stale ? (
        <Text fz={13} c="dimmed">
          重讀失敗，顯示的是上一次的數字
        </Text>
      ) : null}
    </Card>
  );
}
