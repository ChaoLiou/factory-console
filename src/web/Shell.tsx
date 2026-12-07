import { SegmentedControl, Title, useMantineColorScheme, type MantineColorScheme } from "@mantine/core";
import type { ReactNode } from "react";
import type { Console } from "../shared/model.ts";
import type { PendingGate } from "../shared/gate-notify.ts";
import { Top } from "./Home.tsx";
import { GateTip } from "./notify/GateTip.tsx";
import { NavBar } from "./nav/NavBar.tsx";
import { StaleBanner } from "./poll/StaleBanner.tsx";
import { UpdatedAt } from "./poll/UpdatedAt.tsx";
import type { Stale } from "./poll/usePoll.ts";
import type { Route } from "./route.ts";

// 側欄的三個連結只跳同一頁的錨點，不新增路由，不送事件。
export const ANCHORS = [
  { id: "waiting", label: "等廠主" },
  { id: "open", label: "開著的" },
  { id: "closed", label: "關掉的" },
] as const;

const SCHEMES: { value: MantineColorScheme; label: string }[] = [
  { value: "light", label: "亮" },
  { value: "dark", label: "暗" },
  { value: "auto", label: "跟著系統" },
];

function ColorSwitch(): ReactNode {
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  return (
    <SegmentedControl
      aria-label="色彩"
      orientation="vertical"
      fullWidth
      data={SCHEMES}
      value={colorScheme}
      onChange={(v) => setColorScheme(v as MantineColorScheme)}
    />
  );
}

// 每一頁同一個版面：左側欄、右內容區。內容區頂端是 repo 與沒有憑證的標記。
// poll 只有首頁用：頂端的更新時間與讀不到的橫幅。其他頁不重讀，不畫。
export function Shell({
  info,
  route,
  poll,
  gate,
  children,
}: {
  info: Console;
  route: Route;
  poll?: { lastOk: string | null; intervalMs: number; stale: Stale | null };
  gate?: PendingGate[];
  children: ReactNode;
}): ReactNode {
  return (
    <div className="shell">
      <aside className="shell-side">
        <Title order={1} size="h3">
          工廠控制台
        </Title>
        <nav aria-label="頁內">
          {ANCHORS.map((a) => (
            <a key={a.id} href={`#${a.id}`}>
              {a.label}
            </a>
          ))}
        </nav>
        <ColorSwitch />
      </aside>
      <main className="shell-main">
        {gate !== undefined && gate.length > 0 ? (
          <div className="shell-tip">
            <GateTip batch={gate} />
          </div>
        ) : null}
        {poll !== undefined && route.page === "home" ? (
          <>
            <UpdatedAt lastOk={poll.lastOk} intervalMs={poll.intervalMs} stale={poll.stale} />
            <StaleBanner stale={poll.stale} />
          </>
        ) : null}
        <Top info={info} />
        <NavBar route={route} />
        {children}
      </main>
    </div>
  );
}
