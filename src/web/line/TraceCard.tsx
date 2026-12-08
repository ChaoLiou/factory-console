import { Alert, Box, Collapse, Group, Table, Text as MText, Title, UnstyledButton } from "@mantine/core";
import { useId, useState, type ReactNode } from "react";
import type { StationTrace, TraceRound, TraceToolCall } from "../../shared/model.ts";
import { highRule, repeatedFailureRule } from "../../shared/trace-rules.ts";
import { Blocked as BlockedIcon, Collapsed, Done, Expanded, Failed, SeverityMajor, type IconComponent } from "../icons/index.ts";
import { Icon } from "../icons/Icon.tsx";
import { formatTime } from "../time.ts";

// 動作紀錄卡。圖示是裝飾（aria-hidden），意思靠旁邊的字。

const NONE = "沒有";

// 「其他」沒有同義的圖示，維持文字符號。
const RESULT: Record<TraceRound["result"], { icon: IconComponent | string; text: string; color: string }> = {
  success: { icon: Done, text: "成功", color: "teal" },
  failure: { icon: Failed, text: "失敗", color: "red" },
  other: { icon: "？", text: "其他", color: "gray" },
};

function Glyph({ of }: { of: IconComponent | string }): ReactNode {
  return typeof of === "string" ? (
    <span data-icon aria-hidden="true">
      {of}
    </span>
  ) : (
    <Icon of={of} size={14} />
  );
}

export function formatTokens(n: number | null): string {
  return n === null ? NONE : n.toLocaleString("en-US");
}

// 一輪跑了多久。秒向下取整。null 是缺，不是 0。
export function formatDuration(ms: number | null): string {
  if (ms === null) return NONE;
  if (ms < 1000) return "不到 1 秒";
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return `${sec} 秒`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} 分 ${sec % 60} 秒`;
  return `${Math.floor(min / 60)} 時 ${min % 60} 分`;
}

function formatCost(n: number | null): string {
  if (n === null) return NONE;
  if (n < 0.01) return "小於 $0.01";
  return `$${n.toFixed(2)}`;
}

export function Missing({ n }: { n: number }): ReactNode {
  return n > 0 ? (
    <MText span size="xs" c="dimmed">
      {" "}
      不含缺的 {n} 輪
    </MText>
  ) : null;
}

function High(): ReactNode {
  return (
    <MText span size="xs" fw={700} c="grape" data-flag="high">
      {" "}
      <Glyph of={SeverityMajor} /> 偏高
    </MText>
  );
}

function Blocked({ n }: { n: number }): ReactNode {
  return (
    <MText span size="xs" fw={700} c="orange" data-flag="blocked">
      <Glyph of={BlockedIcon} /> 被擋 {n} 次
    </MText>
  );
}

function Cell({ label, children }: { label: string; children: ReactNode }): ReactNode {
  return (
    <Box style={{ border: "1px solid var(--mantine-color-default-border)", borderRadius: 6, padding: "6px 10px" }}>
      <MText size="xs" c="dimmed">
        {label}
      </MText>
      <MText fw={700}>{children}</MText>
    </Box>
  );
}

function Summary({ trace }: { trace: StationTrace }): ReactNode {
  const s = trace.summary;
  return (
    <Box data-part="summary" my="xs">
      <Box data-part="totals" style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 8 }}>
        <Cell label="輪數">{s.rounds}</Cell>
        <Cell label="失敗">
          {s.failed_rounds > 0 ? (
            <MText span inherit c="red">
              <Glyph of={Failed} /> {s.failed_rounds} 輪
            </MText>
          ) : (
            `${s.failed_rounds} 輪`
          )}
        </Cell>
        <Cell label="token">
          {formatTokens(s.tokens)}
          <Missing n={s.tokens_missing} />
        </Cell>
        <Cell label="時間">
          {formatDuration(s.duration_ms)}
          <Missing n={s.duration_missing} />
        </Cell>
        <Cell label="費用">
          {formatCost(s.cost)}
          <Missing n={s.cost_missing} />
        </Cell>
        <Cell label="被擋">
          {s.blocked === null ? (
            NONE
          ) : s.blocked > 0 ? (
            <MText span inherit c="orange">
              <Glyph of={BlockedIcon} /> {s.blocked} 次
            </MText>
          ) : (
            `${s.blocked} 次`
          )}
          <Missing n={s.blocked_missing} />
        </Cell>
      </Box>
      <Box mt="xs">
        <Cell label="模型">{s.models.length > 0 ? s.models.join("、") : NONE}</Cell>
      </Box>
    </Box>
  );
}

function Rules(): ReactNode {
  return (
    <Box data-part="rules" my="xs">
      <MText size="xs" c="dimmed">
        {repeatedFailureRule()}
      </MText>
      <MText size="xs" c="dimmed">
        {highRule()}
      </MText>
    </Box>
  );
}

// 開始時間由舊到新，null 排最後。相同的保持原順序。
function sortTools(tools: TraceToolCall[]): TraceToolCall[] {
  return tools
    .map((t, i) => ({ t, i }))
    .sort((a, b) => {
      const x = a.t.started_at;
      const y = b.t.started_at;
      if (x === null && y === null) return a.i - b.i;
      if (x === null) return 1;
      if (y === null) return -1;
      return x < y ? -1 : x > y ? 1 : a.i - b.i;
    })
    .map((e) => e.t);
}

function ToolRow({ tool }: { tool: TraceToolCall }): ReactNode {
  const status = tool.denied
    ? { icon: BlockedIcon, text: "被擋", color: "orange" }
    : tool.failed
      ? { icon: Failed, text: "失敗", color: "red" }
      : { icon: Done, text: "完成", color: "teal" };
  return (
    <Group data-part="tool" gap="sm" align="flex-start" wrap="nowrap" py={2}>
      <MText size="sm" fw={700} data-col="name" style={{ minWidth: 70 }}>
        {tool.name}
      </MText>
      <MText size="sm" c={status.color} data-col="status" style={{ minWidth: 70 }}>
        <Glyph of={status.icon} /> {status.text}
      </MText>
      <MText size="xs" c="dimmed" data-col="time" style={{ minWidth: 150 }}>
        {tool.started_at === null ? NONE : formatTime(tool.started_at)}
      </MText>
      <MText size="sm" component="div" style={{ flex: 1, minWidth: 0 }}>
        <code style={{ whiteSpace: "pre-wrap", wordBreak: "break-all" }}>{tool.input}</code>
        {tool.input_truncated ? <MText span size="xs" c="dimmed">…已截斷</MText> : null}
      </MText>
    </Group>
  );
}

const COLUMNS = ["輪", "開始時間", "結果", "模型", "對話輪數", "token", "跑了多久", "費用", "被擋", "工具呼叫數"];

function RoundRow({ round, index }: { round: TraceRound; index: number }): ReactNode {
  const [open, setOpen] = useState(false);
  const panel = useId();
  const r = RESULT[round.result];
  const blocked = round.blocked ?? 0;
  return (
    <>
      <Table.Tr data-part="round">
        <Table.Td data-col="index">
          <UnstyledButton
            type="button"
            aria-expanded={open}
            aria-controls={panel}
            aria-label={`第 ${index} 輪，展開看工具呼叫`}
            onClick={() => setOpen((v) => !v)}
          >
            <Glyph of={open ? Expanded : Collapsed} /> {index}
          </UnstyledButton>
        </Table.Td>
        <Table.Td data-col="started">{formatTime(round.started_at)}</Table.Td>
        <Table.Td data-col="result">
          <MText span size="sm" fw={700} c={r.color} data-result={round.result}>
            <Glyph of={r.icon} /> {r.text}
          </MText>
        </Table.Td>
        <Table.Td data-col="model">{round.model ?? NONE}</Table.Td>
        <Table.Td data-col="turns">{round.turns === null ? NONE : round.turns}</Table.Td>
        <Table.Td data-col="tokens">
          {formatTokens(round.tokens)}
          {round.tokens_high ? <High /> : null}
        </Table.Td>
        <Table.Td data-col="duration">
          {formatDuration(round.duration_ms)}
          {round.duration_high ? <High /> : null}
        </Table.Td>
        <Table.Td data-col="cost">{formatCost(round.cost)}</Table.Td>
        <Table.Td data-col="blocked">{round.blocked === null ? NONE : blocked > 0 ? <Blocked n={blocked} /> : 0}</Table.Td>
        <Table.Td data-col="tool-count">{round.tools.length}</Table.Td>
      </Table.Tr>
      <Table.Tr data-part="round-tools" hidden={!open}>
        <Table.Td colSpan={COLUMNS.length} id={panel}>
          <Collapse expanded={open}>
            <Box ml="md" my="xs">
              {round.tools.length === 0 ? (
                <MText size="sm" c="dimmed">
                  這一輪沒有工具呼叫
                </MText>
              ) : (
                sortTools(round.tools).map((t, i) => <ToolRow key={`${t.name}-${t.started_at ?? "none"}-${i}`} tool={t} />)
              )}
            </Box>
          </Collapse>
        </Table.Td>
      </Table.Tr>
    </>
  );
}

export function TraceCard({ trace }: { trace: StationTrace | null }): ReactNode {
  if (trace === null) {
    return (
      <section className="trace-card" aria-label="動作紀錄">
        <Title order={4} size="h5">
          動作紀錄
        </Title>
        <MText>沒有動作紀錄</MText>
      </section>
    );
  }
  return (
    <section className="trace-card" aria-label="動作紀錄">
      <Title order={4} size="h5">
        動作紀錄
      </Title>
      <MText size="sm" c="dimmed">
        共 {trace.summary.rounds} 輪
      </MText>
      {trace.repeated_failure ? (
        <Alert color="red" variant="outline" my="xs" data-part="repeated-failure">
          <Glyph of={Failed} /> <MText span inherit fw={700}>失敗多次</MText>{" "}這一站失敗 {trace.summary.failed_rounds} 輪
        </Alert>
      ) : null}
      <Summary trace={trace} />
      <Rules />
      <div data-part="rounds" className="trace-table-wrap">
        <Table className="trace-table">
          <Table.Thead>
            <Table.Tr>
              {COLUMNS.map((c) => (
                <Table.Th key={c} scope="col">
                  {c}
                </Table.Th>
              ))}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {trace.rounds.map((r, i) => (
              <RoundRow key={r.id} round={r} index={i + 1} />
            ))}
          </Table.Tbody>
        </Table>
      </div>
    </section>
  );
}
