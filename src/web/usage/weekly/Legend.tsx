import type { ReactNode } from "react";
import { LEGEND, verdictColorClass } from "./format.ts";

export function Legend(): ReactNode {
  return (
    <div className="wk-legend">
      字的意思：
      {LEGEND.map((l) => (
        <span key={l.verdict} className={verdictColorClass(l.verdict)}>
          <span className="wk-dot" aria-hidden="true" />
          {l.text}
        </span>
      ))}
      一般文字（粗）＝過關。有底線的能點。沒有超過標準的數字不上色。
    </div>
  );
}
