import type { ReactNode } from "react";
import { preferDesktop } from "../useIsMobile.ts";

// 手機外殼：標題、內容區、底部導覽（只有「等你決定」）、每一頁都有的「電腦版」連結。
// 內容區在等你決定清單（D 塊）合併之前先放一行建置中。
export function MobileShell({ children }: { children?: ReactNode }): ReactNode {
  return (
    <div className="m-shell">
      <header className="m-header">
        <h1>工廠控制台</h1>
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
