import { Title } from "@mantine/core";
import { useEffect, useRef, type ReactNode } from "react";
import type { Console, Task } from "../../shared/model.ts";
import type { SkippedEntry } from "../../shared/skipped.ts";
import { Bell } from "../notify/Bell.tsx";
import { useDispatch } from "../dispatch/DispatchButton.tsx";
import type { Stale } from "../poll/usePoll.ts";
import type { Route } from "../route.ts";
import { ActionMenu } from "./ActionMenu.tsx";
import { MainNav } from "./NavBar.tsx";
import { navModel } from "./navModel.ts";
import { RepoChip } from "./RepoChip.tsx";
import { SettingsMenu } from "./SettingsMenu.tsx";

export interface PollView {
  lastOk: string | null;
  intervalMs: number;
  stale: Stale | null;
}

// 頂端一條，每一頁同一條（包括讀取中）。依序：標題、主導覽，靠右由左到右是鈴鐺、
// 動作按鈕（跑派工、新任務兩個置中視窗）、設定（亮暗）、repo 元件（RepoChip）。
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
  const dispatch = useDispatch();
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
          Fac Console
        </Title>
        <div data-top="nav">
          <MainNav current={v.current} tasks={tasks} />
        </div>
        <div className="top-right">
          <span data-top="bell">
            <Bell skipped={skipped} badge />
          </span>
          <span data-top="action">
            <ActionMenu dispatch={dispatch} />
          </span>
          <span data-top="settings">
            <SettingsMenu />
          </span>
          <RepoChip info={info} route={route} poll={poll} />
        </div>
      </header>
    </div>
  );
}
