import type { ReactNode } from "react";
import type { Task } from "../shared/model.ts";

// 等廠主：每一筆旁邊寫它在等廠主做什麼。
export function Waiting({ tasks }: { tasks: Task[] }): ReactNode {
  const waiting = tasks.filter((t) => t.line.waiting.length > 0);
  return (
    <section id="waiting" className="waiting" aria-label="等廠主">
      <h2>等廠主</h2>
      {waiting.length === 0 ? (
        <p>沒有任務在等廠主</p>
      ) : (
        <ul>
          {waiting.map((t) => (
            <li key={t.number}>
              <a href={`#task-${t.number}`}>
                #{t.number}　{t.title}
              </a>
              　<span className="waiting-for">{t.line.waiting.join("；")}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
