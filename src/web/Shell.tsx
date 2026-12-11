import type { ReactNode } from "react";
import type { Console, Task } from "../shared/model.ts";
import type { PendingGate } from "../shared/gate-notify.ts";
import type { SkippedEntry } from "../shared/skipped.ts";
import { GateTip } from "./notify/GateTip.tsx";
import { Breadcrumb } from "./nav/NavBar.tsx";
import { navModel } from "./nav/navModel.ts";
import { TopBar, type PollView } from "./nav/TopBar.tsx";
import { StaleBanner } from "./poll/StaleBanner.tsx";
import type { Route } from "./route.ts";

// 每一頁同一個版面：頂端一條、下面是內容區。沒有側欄。
// info 是 null 時是還在讀取：頂端照樣畫，欄位寫「還沒有資料」。
// poll 只有首頁用：頂端的更新時間與讀不到的橫幅。其他頁不重讀，不畫。
export function Shell({
  info,
  route,
  tasks = [],
  poll,
  gate,
  skipped,
  onDismiss,
  children,
}: {
  info: Console | null;
  route: Route;
  tasks?: Task[];
  poll?: PollView;
  gate?: PendingGate[];
  skipped?: SkippedEntry[];
  onDismiss?: (batch: PendingGate[]) => void;
  children: ReactNode;
}): ReactNode {
  return (
    <div className="shell">
      <TopBar info={info} route={route} tasks={tasks} poll={poll} skipped={skipped} />
      <main className={route.page === "home" ? "shell-main is-home" : "shell-main"}>
        {gate !== undefined && gate.length > 0 ? (
          <GateTip batch={gate} {...(onDismiss === undefined ? {} : { onDismiss })} />
        ) : null}
        {poll !== undefined && route.page === "home" ? <StaleBanner stale={poll.stale} /> : null}
        <Breadcrumb crumbs={navModel(route, tasks).crumbs} />
        {children}
      </main>
    </div>
  );
}
