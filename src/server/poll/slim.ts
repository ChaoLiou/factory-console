import type { Task } from "../../shared/model.ts";

// /api/poll 對已關掉的任務送瘦的版本：拿掉 line.stations 與 line.edges，其餘欄位照舊。
// 開著的任務原樣，同一個物件。前端用 mergeSlim 換回先前讀過的完整版。
export function slimClosed(tasks: Task[]): Task[] {
  return tasks.map((t) =>
    t.state === "closed" ? { ...t, slim: true, line: { ...t.line, stations: [], edges: [] } } : t,
  );
}
