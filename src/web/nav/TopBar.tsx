import { Button, Title } from "@mantine/core";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Console, Task } from "../../shared/model.ts";
import type { SkippedEntry } from "../../shared/skipped.ts";
import { Bell } from "../notify/Bell.tsx";
import { DispatchTrigger, useDispatch } from "../dispatch/DispatchButton.tsx";
import type { Stale } from "../poll/usePoll.ts";
import type { Route } from "../route.ts";
import { MainNav } from "./NavBar.tsx";
import { navModel } from "./navModel.ts";
import { Panel, type PanelKind } from "./Panel.tsx";
import { RepoChip } from "./RepoChip.tsx";
import { SettingsMenu } from "./SettingsMenu.tsx";

export interface PollView {
  lastOk: string | null;
  intervalMs: number;
  stale: Stale | null;
}

// 頂端一條，每一頁同一條（包括讀取中）。依序：標題、主導覽、repo 元件（RepoChip）、
// 靠右的跑派工、開新任務、亮暗位置。面板在它下面展開，同一時間只開一個。
// 憑證狀態與更新時間在 RepoChip 的浮層裡，平常不畫。poll 只有首頁給，交給 RepoChip。
export function TopBar({
  info,
  route,
  tasks,
  poll,
  skipped = [],
}: {
  info: Console | null;
  route: Route;
  tasks: Task[];
  poll?: PollView | undefined;
  skipped?: readonly SkippedEntry[] | undefined;
}): ReactNode {
  const [open, setOpen] = useState<PanelKind | null>(null);
  const dispatch = useDispatch();
  const toggle = (k: PanelKind): void => setOpen((cur) => (cur === k ? null : k));
  const v = navModel(route, tasks);
  const headerRef = useRef<HTMLElement>(null);

  // 把頂端的高度寫進 --top-bar-h，頁內提示用它排在頂端下面。沒有 ResizeObserver 就不量。
  useEffect(() => {
    const el = headerRef.current;
    if (el === null || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      document.documentElement.style.setProperty("--top-bar-h", `${el.offsetHeight}px`);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div className="top-wrap">
      <header className="top-bar" ref={headerRef}>
        <Title order={1} size="h3" className="wordmark" data-top="title">
          Console
        </Title>
        <div data-top="nav">
          <MainNav current={v.current} tasks={tasks} />
        </div>
        <div className="top-right">
          <RepoChip info={info} route={route} poll={poll} />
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
              新任務
            </Button>
          </span>
          <span data-top="bell">
            <Bell skipped={skipped} />
          </span>
          <span data-top="settings">
            <SettingsMenu />
          </span>
        </div>
      </header>
      <Panel kind={open} dispatch={dispatch} />
    </div>
  );
}
