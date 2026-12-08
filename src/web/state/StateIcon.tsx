import type { ReactNode } from "react";
import type { TaskState } from "../../shared/model.ts";

// 24 格 viewBox，用 currentColor 上色。不靠字型，沒有 emoji 字型的環境也看得到。
const LOOK: Record<TaskState, { path: string; stroke: boolean; text: string }> = {
  running: { path: "M8 5l11 7-11 7z", stroke: false, text: "工人跑中" },
  waiting: {
    path: "M12 4a3.5 3.5 0 1 1 0 7a3.5 3.5 0 0 1 0-7zM5 20c0-4 3-6.5 7-6.5s7 2.5 7 6.5z",
    stroke: false,
    text: "等廠主",
  },
  queued: {
    path: "M12 4a8 8 0 1 1 0 16a8 8 0 0 1 0-16zM12 8v4.5l3 2",
    stroke: true,
    text: "排隊",
  },
};

function Glyph({ state }: { state: TaskState }): ReactNode {
  const { path, stroke } = LOOK[state];
  return (
    <span className="state-glyph" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true" focusable="false">
        {stroke ? (
          <path d={path} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <path d={path} fill="currentColor" />
        )}
      </svg>
    </span>
  );
}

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
        <Glyph state={state} />
      </span>
    );
  }
  return (
    <span className={`state-icon ${state}${large ? " large" : ""}`}>
      <Glyph state={state} />
      <span className="state-text">{look.text}</span>
    </span>
  );
}
