import { Card, Text } from "@mantine/core";
import type { ReactNode } from "react";
import type { UsageResponse } from "../../shared/model.ts";
import { formatCost, formatTokens, percentVsAvg } from "./format.ts";

// 主數字是今天金額。金額是依 API 定價換算的，不是帳單。沒有按鈕。
export function ClaudeCard({ claude, stale }: { claude: UsageResponse["claude"]; stale: boolean }): ReactNode {
  const pct = claude.avg7 === null ? null : percentVsAvg(claude.today.cost, claude.avg7.cost);
  return (
    <Card withBorder padding="md" aria-label="Claude">
      <Text fz="xs" fw={500} c="dimmed">
        Claude 今天
      </Text>
      {claude.ok ? (
        <>
          <Text fz={24} fw={700} className="tabular-nums">
            {formatCost(claude.today.cost)}
          </Text>
          <Text fz="sm" className="tabular-nums">
            {formatTokens(claude.today.tokens)}
          </Text>
          {pct === null ? (
            <Text fz={13} c="dimmed">
              沒有可比的
            </Text>
          ) : (
            <Text fz={13} c="dimmed" className="tabular-nums">
              比 7 日平均 {formatCost(claude.avg7?.cost ?? 0)} {pct}
            </Text>
          )}
          <Text fz={13} c="dimmed">
            依 API 定價換算，非帳單，也不是剩餘量
          </Text>
        </>
      ) : (
        <Text fz="sm" c="red.6">
          動作紀錄讀取失敗
        </Text>
      )}
      {stale ? (
        <Text fz={13} c="dimmed">
          重讀失敗，顯示的是上一次的數字
        </Text>
      ) : null}
    </Card>
  );
}
