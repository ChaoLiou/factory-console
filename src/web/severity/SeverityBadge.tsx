import type { ReactNode } from "react";
import { SEVERITY, type SeverityView } from "../../shared/severity.ts";

// 等級標示：圖示加名字，不只靠顏色與外框。
// level 是 null（沒標籤或互相矛盾）寫「還沒分級」，與「一般」的文字、外框都不同。
const CLASS = { major: "s3", important: "s2", notice: "s1", normal: "s0" } as const;
const MARK = { major: "▲ ", important: "▲ ", notice: "▲ ", normal: "" } as const;

export function SeverityBadge({ severity }: { severity: SeverityView }): ReactNode {
  const level = severity.level;
  if (level === null) {
    return (
      <span className="sev unrated" data-severity="unrated">
        ？ 還沒分級
      </span>
    );
  }
  return (
    <span className={`sev ${CLASS[level]}`} data-severity={level}>
      {MARK[level]}
      {SEVERITY[level].name}
    </span>
  );
}
