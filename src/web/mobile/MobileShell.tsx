import type { ReactNode } from "react";
import type { Console } from "../../shared/model.ts";
import { RepoChip } from "../nav/RepoChip.tsx";
import { ThemeMenu } from "../nav/ThemeMenu.tsx";
import type { Route } from "../route.ts";
import { preferDesktop } from "../useIsMobile.ts";

// 手機外殼：頂端（標題、repo 元件、亮暗下拉）、內容區、底部導覽（只有「等你決定」）、每一頁都有的「電腦版」連結。
// info 與 route 選填：沒給 info 與 route 就不畫 repo 元件，亮暗下拉照畫。不給 poll，浮層走「HH:MM 更新」。
// 內容區在等你決定清單（D 塊）合併之前先放一行建置中。
export function MobileShell({
  children,
  info,
  route,
}: {
  children?: ReactNode;
  info?: Console | null;
  route?: Route;
}): ReactNode {
  return (
    <div className="m-shell">
      <header className="m-header">
        <h1>工廠控制台</h1>
        {info !== undefined && route !== undefined ? <RepoChip info={info} route={route} /> : null}
        <ThemeMenu />
      </header>
      <main className="m-main">{children ?? <p>手機版建置中</p>}</main>
      <footer className="m-footer">
        <a className="m-desktop" href="#/" onClick={() => preferDesktop()}>
          電腦版
        </a>
        <nav aria-label="主要" className="m-nav">
          <a href="#/m" aria-current="page">
            等你決定
          </a>
        </nav>
      </footer>
    </div>
  );
}
