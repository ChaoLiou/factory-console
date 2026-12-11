import { Card, Code, Group, Stack, Text, Tooltip } from "@mantine/core";
import type { ReactNode } from "react";
import type { Task, UsageResponse } from "../../shared/model.ts";

const SHARED = ["實作", "審查", "驗證", "規格"];
const MAX_ROWS = 5;

// n 是實作、審查、驗證、規格四站在跑的數量，這四站共用 dispatch.parallel 的位子。
export function WorkersCard({
  workers,
  tasks,
  stale,
}: {
  workers: UsageResponse["workers"];
  tasks: Task[];
  stale: boolean;
}): ReactNode {
  const n = workers.runs.filter((r) => SHARED.includes(r.station)).length;
  const limit = workers.limit === null ? "？" : String(workers.limit);
  const shown = workers.runs.slice(0, MAX_ROWS);
  const more = workers.runs.length - shown.length;
  return (
    <Card withBorder padding="md" aria-label="工人">
      <Text fz="xs" fw={500} c="dimmed">
        工人
      </Text>
      {workers.ok ? (
        <>
          <Text fz={24} fw={700} className="tabular-nums">
            {n} / {limit}
          </Text>
          <Text fz={13} c="dimmed">
            實作、審查、驗證、規格 / 上限
          </Text>
          {workers.runs.length === 0 ? (
            <Text fz="sm" mt="xs">
              沒有工人在跑
            </Text>
          ) : (
            <Stack gap={4} mt="xs" className="usage-workers">
              {shown.map((r) => {
                const title = tasks.find((t) => t.number === r.task)?.title;
                return (
                  <Group key={`${r.task}-${r.station}`} gap={8} wrap="nowrap" miw={0} data-worker="">
                    <Code fz="xs">#{r.task}</Code>
                    {title === undefined ? null : (
                      <Tooltip label={title}>
                        <Text span truncate miw={0} fz="sm" style={{ flex: 1 }}>
                          {title}
                        </Text>
                      </Tooltip>
                    )}
                    <Text span fz="sm" c="dimmed" style={{ marginLeft: "auto", flexShrink: 0 }}>
                      {r.station}
                    </Text>
                  </Group>
                );
              })}
            </Stack>
          )}
          {more > 0 ? (
            <Text fz={13} c="dimmed">
              另外 {more} 個在跑
            </Text>
          ) : null}
        </>
      ) : (
        <Text fz="sm" c="red.6">
          派工紀錄讀取失敗
        </Text>
      )}
      {stale ? (
        <Text fz={13} c="dimmed">
          重讀失敗，顯示的是上一次的結果
        </Text>
      ) : null}
    </Card>
  );
}
