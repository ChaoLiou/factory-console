import { Button, SegmentedControl, Title, useMantineColorScheme, type MantineColorScheme } from "@mantine/core";
import { useState, type ReactNode } from "react";
import type { Console, Task } from "../../shared/model.ts";
import { DispatchTrigger, useDispatch } from "../dispatch/DispatchButton.tsx";
import { NO_CREDENTIAL } from "../Home.tsx";
import { UpdatedAt } from "../poll/UpdatedAt.tsx";
import type { Stale } from "../poll/usePoll.ts";
import type { Route } from "../route.ts";
import { formatClock } from "../time.ts";
import { MainNav } from "./NavBar.tsx";
import { navModel } from "./navModel.ts";
import { Panel, type PanelKind } from "./Panel.tsx";

const NO_DATA = "還沒有資料";
const HAS_CREDENTIAL = "有憑證，按鈕會送出";

const SCHEMES: { value: MantineColorScheme; label: string }[] = [
  { value: "light", label: "亮" },
  { value: "dark", label: "暗" },
  { value: "auto", label: "跟著系統" },
];

// 只寫 localStorage（Providers 的 colorSchemeManager），不送事件。
function ColorSwitch(): ReactNode {
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  return (
    <SegmentedControl
      aria-label="色彩"
      data={SCHEMES}
      value={colorScheme}
      onChange={(v) => setColorScheme(v as MantineColorScheme)}
    />
  );
}

export interface PollView {
  lastOk: string | null;
  intervalMs: number;
  stale: Stale | null;
}

// 頂端一條，每一頁同一條（包括讀取中）。依序：標題、主導覽、repo 位置（先放 repo、憑證標記、更新時間）、
// 靠右的跑派工、開新任務、亮暗位置。面板在它下面展開，同一時間只開一個。
// info 是 null（還沒讀到 Console）時，repo 與更新時間寫「還沒有資料」。
// poll 只有首頁給：更新時間用 UpdatedAt（有重讀間隔）；其他頁不重讀，只寫「HH:MM 更新」。
export function TopBar({
  info,
  route,
  tasks,
  poll,
}: {
  info: Console | null;
  route: Route;
  tasks: Task[];
  poll?: PollView | undefined;
}): ReactNode {
  const [open, setOpen] = useState<PanelKind | null>(null);
  const dispatch = useDispatch();
  const toggle = (k: PanelKind): void => setOpen((cur) => (cur === k ? null : k));
  const v = navModel(route, tasks);

  let updated: ReactNode;
  if (poll !== undefined && route.page === "home") {
    updated = <UpdatedAt lastOk={poll.lastOk} intervalMs={poll.intervalMs} stale={poll.stale} />;
  } else {
    updated = <span className="top-updated">{info === null ? NO_DATA : `${formatClock(info.now)} 更新`}</span>;
  }

  return (
    <>
      <header className="top-bar">
        <Title order={1} size="h3" data-top="title">
          工廠控制台
        </Title>
        <div data-top="nav">
          <MainNav current={v.current} tasks={tasks} />
        </div>
        <div className="top-repo-slot" data-top="repo-slot">
          <span className="repo" data-top="repo">
            {info === null ? NO_DATA : info.repo}
          </span>
          <span className={info !== null && !info.has_credential ? "no-credential" : "has-credential"} data-top="credential">
            {info === null ? NO_DATA : info.has_credential ? HAS_CREDENTIAL : NO_CREDENTIAL}
          </span>
          <span data-top="updated">{updated}</span>
        </div>
        <span data-top="dispatch">
          <DispatchTrigger
            running={dispatch.run?.running ?? false}
            expanded={open === "dispatch"}
            onRun={() => {
              setOpen("dispatch");
              dispatch.onRun();
            }}
          />
        </span>
        <span data-top="new-task">
          <Button type="button" aria-expanded={open === "new-task"} onClick={() => toggle("new-task")}>
            開新任務
          </Button>
        </span>
        <span data-top="color">
          <ColorSwitch />
        </span>
      </header>
      <Panel kind={open} dispatch={dispatch} />
    </>
  );
}
