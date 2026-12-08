import type { ReactNode } from "react";
import type { TaskState } from "../../shared/model.ts";
import { StateQueued, StateRunning, StateWaiting, type IconComponent } from "../icons/index.ts";
import { Icon } from "../icons/Icon.tsx";

// 圖示來自圖示庫入口，用 currentColor 上色。不靠字型，沒有 emoji 字型的環境也看得到。
const LOOK: Record<TaskState, { icon: IconComponent; text: string }> = {
  running: { icon: StateRunning, text: "進行中" },
  waiting: { icon: StateWaiting, text: "待決定" },
  queued: { icon: StateQueued, text: "待派工" },
};

function Glyph({ state }: { state: TaskState }): ReactNode {
  return (
    <span className="state-glyph" aria-hidden="true">
      <Icon of={LOOK[state].icon} />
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
