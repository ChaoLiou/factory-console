import type { ReactNode } from "react";

// 三欄版面，只管排法，不管內容。
// DOM 順序是右、左、中：窄視窗往下堆疊時 tab 順序與眼睛看到的一致。
// 寬視窗用 grid-template-areas 排回左、中、右（見 styles.css 的 .decision-layout）。
export function DecisionLayout({ left, middle, right }: { left: ReactNode; middle: ReactNode; right: ReactNode }): ReactNode {
  return (
    <div className="decision-layout">
      <aside className="decision-right" data-column="decision">
        {right}
        {/* 留給 #173：沒有內容時不佔高度。這一塊不放東西。 */}
        <div className="decision-slot-alert" data-slot="alert"></div>
      </aside>
      <aside className="decision-left" data-column="related">{left}</aside>
      <div className="decision-middle" data-column="main">{middle}</div>
    </div>
  );
}
