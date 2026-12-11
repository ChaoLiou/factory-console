import { Badge, Card, Text } from "@mantine/core";
import type { ReactNode } from "react";
import type { StatusKind, StatusLine } from "./statusLine.ts";

const COLOR: Record<StatusKind, string> = { running: "blue", warning: "yellow", error: "red", idle: "gray" };
const LABEL: Record<StatusKind, string> = { running: "在跑", warning: "等你", error: "停著", idle: "閒置" };

function Dot({ color }: { color: string }): ReactNode {
  return <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: `var(--mantine-color-${color}-6)` }} />;
}

// 一句話加狀態標示（文字加圓點）。外框顏色四種。沒有按鈕。
export function StatusCard({ line, stale }: { line: StatusLine; stale: boolean }): ReactNode {
  const color = COLOR[line.kind];
  return (
    <Card withBorder padding="md" data-status={line.kind} aria-label="狀態" style={{ borderColor: `var(--mantine-color-${color}-6)` }}>
      <Badge variant="light" color={color} leftSection={<Dot color={color} />}>
        {LABEL[line.kind]}
      </Badge>
      <Text fz={24} fw={700} mt="xs">
        {line.text}
      </Text>
      {stale ? (
        <Text fz={13} c="dimmed">
          重讀失敗，顯示的是上一次的結果
        </Text>
      ) : null}
    </Card>
  );
}
