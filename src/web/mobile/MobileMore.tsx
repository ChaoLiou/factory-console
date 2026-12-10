import type { ReactNode } from "react";
import { ThemeMenu } from "../nav/ThemeMenu.tsx";
import { preferDesktop } from "../useIsMobile.ts";

// 更多頁：三項。前情知識、亮暗切換（只寫本機偏好，不送請求）、電腦版。
export function MobileMore(): ReactNode {
  return (
    <section aria-label="更多" className="m-more" role="list">
      <div className="m-more-item" role="listitem">
        <a href="#/m/learn">前情知識</a>
      </div>
      <div className="m-more-item" role="listitem">
        <span>亮暗切換</span>
        <ThemeMenu />
      </div>
      <div className="m-more-item" role="listitem">
        <a href="#/" onClick={() => preferDesktop()}>
          電腦版
        </a>
      </div>
    </section>
  );
}
