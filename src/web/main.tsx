import "@mantine/core/styles.css";
import "@xyflow/react/dist/style.css";
import "./styles.css";
import { useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { Console, Task } from "../shared/model.ts";
import { DetailPage } from "./detail/DetailPage.tsx";
import { useGlossary } from "./detail/useGlossary.ts";
import { useSpec } from "./detail/useSpec.ts";
import { Home } from "./Home.tsx";
import { Providers } from "./Providers.tsx";
import { parseRoute, type Route } from "./route.ts";
import { relationOf, useRelations, type RelationsState } from "./relations/useRelations.ts";
import { Shell } from "./Shell.tsx";
import { SpecIndex } from "./specs/SpecIndex.tsx";
import { SpecPage } from "./specs/SpecPage.tsx";
import { Trial } from "./Trial.tsx";
import { useAnchorScroll } from "./useAnchorScroll.ts";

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

function TaskRoute(props: {
  number: number | null;
  raw: string;
  tasks: Task[];
  now: string;
  relations: RelationsState;
}): ReactNode {
  const task = props.number === null ? undefined : props.tasks.find((t) => t.number === props.number);
  const spec = useSpec(task);
  const glossary = useGlossary();
  return (
    <DetailPage
      number={props.number}
      raw={props.raw}
      tasks={props.tasks}
      now={props.now}
      relation={props.number === null ? undefined : relationOf(props.relations, props.number)}
      spec={spec}
      glossary={glossary}
    />
  );
}

function App(): ReactNode {
  const [state, setState] = useState<Loaded | null>(null);
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  useEffect(() => {
    void load().then(setState);
  }, []);
  useEffect(() => {
    const onHash = (): void => setRoute(parseRoute(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  // 任務載入之後才要關係，關係慢或壞都不拖住任務。
  const relations = useRelations(state !== null && !("error" in state));
  useAnchorScroll(state === null || "error" in state ? { page: "specs" } : route);
  if (state === null) return <p>讀取中</p>;
  if ("error" in state) return <p className="error">{state.error}</p>;
  if (route.page === "home") {
    return (
      <Shell info={state.info}>
        <Home tasks={state.tasks} relations={relations} />
      </Shell>
    );
  }
  if (route.page === "task") {
    return (
      <Shell info={state.info}>
        <TaskRoute number={route.number} raw={route.raw} tasks={state.tasks} now={state.info.now} relations={relations} />
      </Shell>
    );
  }
  return (
    <Shell info={state.info}>
      <nav>
        <a href="#/">首頁</a>
        {route.page === "spec" ? <a href="#/specs">　規格列表</a> : null}
      </nav>
      {route.page === "spec" ? <SpecPage key={route.name} name={route.name} /> : <SpecIndex />}
    </Shell>
  );
}

// #trial 是 U1 試跑用的暫時入口，U3 換版面時拿掉。
const trial = window.location.hash === "#trial";

createRoot(document.getElementById("root")!).render(
  <Providers>{trial ? <Trial /> : <App />}</Providers>,
);
