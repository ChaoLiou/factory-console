import type { ReactNode } from "react";
import { dayOf } from "./ThreadTable.tsx";
import type { HistoryEntry, Thread } from "./threads.ts";

// 每一列「為什麼」只由編號與標題組出來，不放任何內文的字。
function why(e: HistoryEntry, titles: Map<number, string>): string {
  if (e.derived_from === null) return "起點";
  if (e.cut) return `衍生自 #${e.derived_from}，但形成環，在這裡斷開`;
  if (!e.derived_here) return `衍生自 #${e.derived_from}，不在這一頁`;
  return `衍生自 #${e.derived_from}（${titles.get(e.derived_from) ?? ""}）`;
}

const timeOf = (e: HistoryEntry): number => {
  const n = e.task.closed_at === null ? Number.NaN : Date.parse(e.task.closed_at);
  return Number.isNaN(n) ? Number.NEGATIVE_INFINITY : n;
};

// 沒有日期的當最舊。兩個都是 -Infinity 相減是 NaN，所以先比大小。
const oldestFirst = (a: HistoryEntry, b: HistoryEntry): number => {
  const ta = timeOf(a);
  const tb = timeOf(b);
  if (ta !== tb) return ta < tb ? -1 : 1;
  return a.task.number - b.task.number;
};

export function Context({ thread }: { thread: Thread | null }): ReactNode {
  if (thread === null) return <p>沒有符合的已完成任務</p>;
  const titles = new Map<number, string>();
  for (const e of thread.entries) {
    titles.set(e.task.number, e.task.title);
    for (const c of e.children) titles.set(c.number, c.title);
  }
  const entries = [...thread.entries].sort(oldestFirst);
  return (
    <div className="history-context">
      {entries.map((e) => (
        <div key={e.task.number} className="history-step">
          <div className="history-why">
            {dayOf(e.task.closed_at)} 關閉 · {why(e, titles)}
          </div>
          <div>
            <a href={`#/task/${e.task.number}`}>#{e.task.number}</a> {e.task.title}
          </div>
        </div>
      ))}
    </div>
  );
}
