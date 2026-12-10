import type { Task } from "../../shared/model.ts";
import type { BlockView } from "../../shared/waiting-on.ts";
import type { StateKind } from "../state/StateIcon.tsx";

// 卡片左上角的狀態圖示。排隊的任務看分類：在等是沙漏，關聯未知是斷開的連結，其餘照 place.state。
export function cardState(task: Task, view: BlockView | undefined): StateKind | null {
  const place = task.place;
  if (place === null) return null;
  if (place.state === "queued") {
    if (view?.kind === "waiting") return "holding";
    if (view?.kind === "unknown") return "unlinked";
  }
  return place.state;
}
