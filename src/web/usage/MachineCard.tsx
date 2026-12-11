import { Card, Progress, Text } from "@mantine/core";
import type { ReactNode } from "react";
import type { MachineUsage } from "../../shared/model.ts";
import { machineLevel, type MachineCause, type MachineLevel } from "../../shared/machine-level.ts";

const WORD: Record<MachineLevel, string> = { ok: "有餘裕", warn: "快滿", full: "滿了" };
const COLOR: Record<MachineLevel, string> = { ok: "blue", warn: "yellow", full: "red" };
const CAUSE: Record<MachineCause, string> = { cpu: "CPU", memory: "記憶體" };

function Meter({ label, value, color }: { label: string; value: number; color: string }): ReactNode {
  return <Progress value={Math.min(100, Math.max(0, value))} color={color} aria-label={label} />;
}

// 只顯示，沒有按鈕、沒有計時器。重讀跟用量頁同一條。
export function MachineCard({ machine, stale }: { machine: MachineUsage | undefined; stale: boolean }): ReactNode {
  const staleNote = stale ? (
    <Text fz={13} c="dimmed">
      重讀失敗，顯示的是上一次的數字
    </Text>
  ) : null;

  if (machine === undefined || !machine.ok) {
    return (
      <Card withBorder padding="md" aria-label="機器" className="machine-card machine-fail">
        <Text fz="xs" fw={500} c="dimmed">
          機器
        </Text>
        <Text fz="sm" fw={600} c="red.6">
          <span className="machine-dot" aria-hidden="true" />
          機器用量讀取失敗
        </Text>
        {staleNote}
      </Card>
    );
  }

  const { level, causes } = machineLevel(machine);
  const color = COLOR[level];
  const { cpu, memory } = machine;
  const young = cpu.avg !== null && cpu.minutes < 5;
  return (
    <Card withBorder padding="md" aria-label="機器" className={`machine-card machine-${level}`}>
      <Text fz="xs" fw={500} c="dimmed">
        機器
      </Text>
      <Text fz="sm" fw={600} className="machine-verdict">
        <span className="machine-dot" aria-hidden="true" />
        {WORD[level]}
        {causes.length > 0 ? `（${causes.map((c) => CAUSE[c]).join("、")}）` : ""}
      </Text>

      <Text fz="xs" c="dimmed">
        CPU（現在）
      </Text>
      {cpu.now === null ? (
        <Text fz={24} fw={700}>
          還在量
        </Text>
      ) : (
        <>
          <Text fz={24} fw={700} className="tabular-nums">
            {cpu.now}%
          </Text>
          <Meter label="CPU 現在" value={cpu.now} color={color} />
        </>
      )}
      {cpu.avg === null ? (
        <Text fz="sm" c="dimmed">
          近 5 分鐘平均：還在量，結論只依記憶體
        </Text>
      ) : (
        <Text fz="sm" className="tabular-nums">
          近 5 分鐘平均 {cpu.avg}%{young ? `（只有 ${cpu.minutes} 分鐘的資料）` : ""}
        </Text>
      )}

      <Text fz="xs" c="dimmed" mt={8}>
        記憶體（現在）
      </Text>
      <Text fz={24} fw={700} className="tabular-nums">
        {memory.percent}%
      </Text>
      <Meter label="記憶體 現在" value={memory.percent} color={color} />
      <Text fz="sm" className="tabular-nums">
        {memory.used_gb} / {memory.total_gb} GB
      </Text>
      <Text fz={13} c="dimmed">
        記憶體是分給 WSL 的那一份，不是整台筆電。
      </Text>
      {staleNote}
    </Card>
  );
}
