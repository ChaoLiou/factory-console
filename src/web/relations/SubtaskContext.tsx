import { createContext, useContext, useMemo, type ReactNode } from "react";
import { subtaskView, titleIndex, type SubtaskView, type TitleIndex } from "../../shared/subtask.ts";
import type { RelationsState } from "./useRelations.ts";

export interface SubtaskContextValue {
  index: TitleIndex;
  relations: RelationsState;
}

// 沒有 provider（單元測試、其他入口）：空清單、loading，等於原標題、不寫 of。
const DEFAULT: SubtaskContextValue = { index: new Map(), relations: { phase: "loading" } };
const SubtaskContext = createContext<SubtaskContextValue>(DEFAULT);

export function SubtaskProvider({
  tasks,
  relations,
  children,
}: {
  tasks: readonly { number: number; title: string }[];
  relations: RelationsState;
  children: ReactNode;
}): ReactNode {
  // 編號對標題的 Map 只在 tasks 或 relations 換了才重建，重畫不掃清單。
  const value = useMemo<SubtaskContextValue>(() => ({ index: titleIndex(tasks), relations }), [tasks, relations]);
  return <SubtaskContext.Provider value={value}>{children}</SubtaskContext.Provider>;
}

export function useSubtaskContext(): SubtaskContextValue {
  return useContext(SubtaskContext);
}

// 整個 Task 與只有編號與標題的通知項目（鈴鐺）都是 { number, title }，同一個簽名。
export function useSubtask(task: { number: number; title: string }): SubtaskView {
  const { index, relations } = useContext(SubtaskContext);
  return subtaskView(task, index, relations);
}

export function OfParent({
  of,
  link,
  showTitle = false,
}: {
  of: NonNullable<SubtaskView["of"]>;
  link: boolean;
  showTitle?: boolean;
}): ReactNode {
  const label = `of #${of.number}`;
  const text = showTitle && of.title !== null ? `${label} ${of.title}` : label;
  if (link) {
    return (
      <a className="of-parent" href={`#/task/${of.number}`} title={of.title ?? undefined}>
        {text}
      </a>
    );
  }
  return <span className="of-parent">{text}</span>;
}
