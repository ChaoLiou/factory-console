import type { ReactNode } from "react";
import type { Console, Task } from "../shared/model.ts";
import { NewTask } from "./actions/NewTask.tsx";
import { DispatchButton } from "./dispatch/DispatchButton.tsx";
import { LineView } from "./line/LineView.tsx";
import { Waiting } from "./Waiting.tsx";

export const NO_CREDENTIAL = "沒有憑證，按鈕不會送出";

// 頂端：現在看的 repo，與沒有憑證的標記。每一頁都要有。
export function Top({ info }: { info: Console }): ReactNode {
  return (
    <header className="top">
      <h1>工廠控制台</h1>
      <p>
        <span className="repo">{info.repo}</span>
        {info.has_credential ? null : <span className="no-credential">　{NO_CREDENTIAL}</span>}
      </p>
    </header>
  );
}

// 首頁三區：等廠主、開著的、關掉的。
export function Home({ info, tasks }: { info: Console; tasks: Task[] }): ReactNode {
  const open = tasks.filter((t) => t.state === "open");
  const closed = tasks.filter((t) => t.state === "closed");
  return (
    <main>
      <Top info={info} />
      <nav aria-label="規格">
        <a href="#/specs">規格</a>
      </nav>
      <NewTask />
      <DispatchButton />
      <Waiting tasks={tasks} />
      <section className="open" aria-label="開著的">
        <h2>開著的</h2>
        {open.length === 0 ? <p>沒有開著的任務</p> : open.map((t) => <LineView key={t.number} task={t} />)}
      </section>
      <section className="closed" aria-label="關掉的">
        <h2>關掉的</h2>
        {closed.length === 0 ? <p>沒有關掉的任務</p> : closed.map((t) => <LineView key={t.number} task={t} />)}
      </section>
    </main>
  );
}
