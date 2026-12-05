import type { ReactNode } from "react";
import type { TaskState } from "../../shared/model.ts";

const LOOK: Record<TaskState, { glyph: string; text: string }> = {
  running: { glyph: "▶", text: "工人跑中" },
  waiting: { glyph: "👤", text: "等廠主" },
  queued: { glyph: "🕒", text: "排隊" },
};

// 圓形圖示加文字。不只靠顏色：圖示形狀不同，旁邊還有字。
// compact：窄框用。不畫字，狀態字放在 aria-label，報讀器照樣讀得到。
export function StateIcon({
  state,
  large = false,
  compact = false,
}: {
  state: TaskState;
  large?: boolean;
  compact?: boolean;
}): ReactNode {
  const look = LOOK[state];
  if (compact) {
    return (
      <span className={`state-icon ${state}`} role="img" aria-label={look.text} title={look.text}>
        <span className="state-glyph" aria-hidden="true">
          {look.glyph}
        </span>
      </span>
    );
  }
  return (
    <span className={`state-icon ${state}${large ? " large" : ""}`}>
      <span className="state-glyph" aria-hidden="true">
        {look.glyph}
      </span>
      <span className="state-text">{look.text}</span>
    </span>
  );
}
