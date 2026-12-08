import type { ReactNode } from "react";
import { NewTask } from "../actions/NewTask.tsx";
import { DispatchResult, type DispatchState } from "../dispatch/DispatchButton.tsx";

export type PanelKind = "new-task" | "dispatch";

// 頂端下面展開的面板。同一時間只開一個：開新任務的表單，或派工的結果。
// 開關的按鈕在頂端，aria-expanded 帶在那顆按鈕上。
export function Panel({ kind, dispatch }: { kind: PanelKind | null; dispatch: DispatchState }): ReactNode {
  if (kind === null) return null;
  return (
    <div className="top-panel" data-panel={kind}>
      {kind === "new-task" ? <NewTask /> : <DispatchResult run={dispatch.run} error={dispatch.error} />}
    </div>
  );
}
