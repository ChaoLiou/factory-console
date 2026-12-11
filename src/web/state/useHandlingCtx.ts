import { useMemo } from "react";
import type { HandlingCtx } from "../../shared/handling.ts";
import type { Task } from "../../shared/model.ts";
import type { ReviewGate } from "../decide/queue.ts";
import { useSubtaskContext } from "../relations/SubtaskContext.tsx";
import { useGateSettingsContext } from "../settings/GateSettingsContext.tsx";

// 主任務編號：關係讀到了才有，沒有就 null。
function useParentOf(): (number: number) => number | null {
  const { relations } = useSubtaskContext();
  return useMemo(() => {
    const map = relations.phase === "loaded" && relations.status === "ok" ? relations.relations : undefined;
    return (n: number) => map?.[n]?.parent ?? null;
  }, [relations]);
}

// 判處理方式要的東西，全是已經在記憶體裡的：設定、關係、任務清單。不發請求。
export function useHandlingCtx(tasks: Task[]): HandlingCtx {
  const settings = useGateSettingsContext();
  const parentOf = useParentOf();
  return useMemo(() => {
    const byNumber = new Map(tasks.map((t) => [t.number, t]));
    return {
      settings,
      parent: (t: Task) => {
        const p = parentOf(t.number);
        return p === null ? null : (byNumber.get(p) ?? null);
      },
    };
  }, [settings, parentOf, tasks]);
}

export function useReviewGate(): ReviewGate | undefined {
  const settings = useGateSettingsContext();
  const parentOf = useParentOf();
  return useMemo(() => (settings === null ? undefined : { settings, parentOf }), [settings, parentOf]);
}
