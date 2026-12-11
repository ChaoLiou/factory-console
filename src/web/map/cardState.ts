import type { Task } from "../../shared/model.ts";
import { QUEUED_STATE, type BlockView } from "../../shared/waiting-on.ts";
import type { StateKind } from "../state/StateIcon.tsx";

// 卡片左上角的狀態圖示。排隊的任務看分類：等待中是沙漏，關聯未知是斷開的連結，其餘照 place.state。
// 對照表與擋住者圖示共用（QUEUED_STATE）。
export function cardState(task: Task, view: BlockView | undefined): StateKind | null {
  const place = task.place;
  if (place === null) return null;
  if (place.state === "queued" && view) return QUEUED_STATE[view.kind];
  return place.state;
}
