import { useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { Console, Task } from "../shared/model.ts";
import { Home } from "./Home.tsx";

// 讀失敗就把原因顯示出來，不畫成空的首頁。
type Loaded = { info: Console; tasks: Task[] } | { error: string };

async function load(): Promise<Loaded> {
  try {
    const [c, t] = await Promise.all([fetch("/api/console"), fetch("/api/tasks")]);
    if (!c.ok) return { error: `讀取控制台資訊失敗：${c.status} ${await c.text()}` };
    if (!t.ok) return { error: `讀取任務失敗：${t.status} ${await t.text()}` };
    const info = (await c.json()) as Console;
    const { tasks } = (await t.json()) as { tasks: Task[] };
    return { info, tasks };
  } catch (e) {
    return { error: `讀取失敗：${e instanceof Error ? e.message : String(e)}` };
  }
}

function App(): ReactNode {
  const [state, setState] = useState<Loaded | null>(null);
  useEffect(() => {
    void load().then(setState);
  }, []);
  if (state === null) return <p>讀取中</p>;
  if ("error" in state) return <p className="error">{state.error}</p>;
  return <Home info={state.info} tasks={state.tasks} />;
}

createRoot(document.getElementById("root")!).render(<App />);
