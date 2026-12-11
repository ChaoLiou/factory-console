import { Progress, Tooltip } from "@mantine/core";
import type { ReactNode } from "react";
import type { UsageState } from "../usage/useUsage.ts";
import { usageMenuModel, type MeterRow, type Tone } from "./usageMenuModel.ts";

const COLOR: Record<Tone, string> = { normal: "blue", warn: "yellow", full: "red", stale: "orange" };

function Meter({ row }: { row: MeterRow }): ReactNode {
  const val = (
    <span className={`usage-val usage-${row.failed ? "failed" : row.tone}`} tabIndex={0} title={row.tip === "" ? undefined : row.tip}>
      {row.note ? <span className="usage-note">{row.note} </span> : null}
      {row.text}
    </span>
  );
  return (
    <div className="usage-row" data-usage={row.key} data-tone={row.tone}>
      <div className="usage-line">
        <span className="usage-name">{row.name}</span>
        {row.tip === "" ? val : <Tooltip label={<span style={{ whiteSpace: "pre-line" }}>{row.tip}</span>}>{val}</Tooltip>}
      </div>
      {row.pct === null ? null : <Progress size={6} value={row.pct} color={COLOR[row.tone]} aria-label={`${row.name} 已使用`} />}
    </div>
  );
}

// 選單的即時用量：六行，已使用量加進度條；Claude 一行沒有條。不顯示更新時間。
export function UsageMenuSection({ state }: { state: UsageState }): ReactNode {
  const m = usageMenuModel(state.usage, state.stale);
  return (
    <section className="usage-menu" data-top="usage" aria-label="即時用量">
      <div className="usage-title">
        <span>即時用量</span>
        <span className={`usage-status usage-status-${m.kind === "none" ? "error" : m.status.kind}`} data-usage="status">
          {m.kind === "none" ? m.text : m.status.text}
        </span>
      </div>
      {m.kind === "ready" ? (
        <>
          {m.rows.map((r) => (
            <Meter key={r.key} row={r} />
          ))}
          <div className="usage-row usage-claude" data-usage="claude">
            <span className="usage-name">Claude 今日</span>
            <Tooltip label={<span style={{ whiteSpace: "pre-line" }}>{m.claude.tip}</span>}>
              <span className={`usage-val ${m.claude.failed ? "usage-failed" : ""}`} tabIndex={0} title={m.claude.tip}>
                {m.claude.text}
              </span>
            </Tooltip>
          </div>
        </>
      ) : null}
    </section>
  );
}
