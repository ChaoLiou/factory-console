import type { ReactNode } from "react";
import type { Task } from "../../shared/model.ts";
import { Heading } from "../heading/Heading.tsx";
import { sortInBox, waitingTasks } from "../map/PipelineMap.tsx";
import { SeverityBadge } from "../severity/SeverityBadge.tsx";
import { AgeBadge } from "../state/AgeBadge.tsx";

// 右欄：等你決定的任務，等級高的在最上面，同級等最久的在前，還沒分級的在已分級之後。
// 只收 tasks 與 now，沒有函式 prop，沒有按鈕；「處理」是連到詳細頁的連結。
// 標題與說明是別人寫的，一律當文字節點放。
export function WaitingList({ tasks, now }: { tasks: Task[]; now: string }): ReactNode {
  // waitingTasks 回新陣列。等級排序用框內同一個比較，不另寫一份。
  const list = waitingTasks(tasks).sort(sortInBox);
  return (
    <section aria-label="等你決定" className="waiting-col">
      <div className="waiting-scroll">
      <Heading title="等你決定" sub={`${list.length} 筆 · 等級高、等最久的在最上面`} />
      {list.length === 0 ? <p className="waiting-empty">沒有任務在等你</p> : null}
      {list.map((t) => {
        const place = t.place!;
        const what = t.line.waiting.length > 0 ? t.line.waiting.join("；") : `在${place.box}等你`;
        return (
          <article key={t.number} data-card="" className="waiting-card">
            <div className="waiting-card-head">
              <span className="waiting-box">{place.box}</span>
              <span className="task-no">#{t.number}</span>
              <AgeBadge now={now} since={place.since} />
              <SeverityBadge severity={t.severity} />
            </div>
            <p className="waiting-title">{t.title}</p>
            <p className="waiting-what">{what}</p>
            <a className="waiting-go" href={`#/task/${t.number}`}>
              處理
            </a>
          </article>
        );
      })}
      </div>
    </section>
  );
}
