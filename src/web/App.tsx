import { useEffect, useState, type ReactNode } from "react";
import type { Task } from "../shared/model.ts";
import { DetailPage } from "./detail/DetailPage.tsx";
import { useGlossary } from "./detail/useGlossary.ts";
import { useSpec } from "./detail/useSpec.ts";
import { Home } from "./Home.tsx";
import { LoadingScreen } from "./load/LoadingScreen.tsx";
import { BLOCKING, useLoad } from "./load/useLoad.ts";
import { parseRoute, type Route } from "./route.ts";
import { relationOf, type RelationsState } from "./relations/useRelations.ts";
import { Shell } from "./Shell.tsx";
import { SpecIndex } from "./specs/SpecIndex.tsx";
import { SpecPage } from "./specs/SpecPage.tsx";
import { useAnchorScroll } from "./useAnchorScroll.ts";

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

export function App(): ReactNode {
  const load = useLoad();
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onHash = (): void => setRoute(parseRoute(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  // 關係從串流來，ready 之後才讀完，慢或壞都不拖住任務。
  const { ready, relations } = load;
  useAnchorScroll(ready === null ? { page: "specs" } : route);
  // 還沒 ready，或讀失敗：停在讀取畫面。
  if (ready === null) return <LoadingScreen state={load} />;
  const state = ready;
  // P1 暫時：首頁之外的頁，等三類不擋的都 done 才進。任一類 fail 就留在讀取畫面。P2 才放寬成只等那一頁要的。
  const late = load.lines.filter((l) => !BLOCKING.has(l.key));
  if (route.page !== "home" && late.some((l) => l.state !== "done")) {
    return <LoadingScreen state={{ ...load, failed: late.some((l) => l.state === "fail") }} />;
  }
  if (route.page === "home") {
    return (
      <Shell info={state.info}>
        <Home tasks={state.tasks} now={state.info.now} />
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
