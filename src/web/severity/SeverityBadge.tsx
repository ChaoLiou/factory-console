import type { ReactNode } from "react";
import { SEVERITY, type SeverityView } from "../../shared/severity.ts";
import { Icon } from "../icons/Icon.tsx";
import { SeverityImportant, SeverityMajor, SeverityUnrated, type IconComponent } from "../icons/index.ts";

// 等級標示：圖示加名字，不只靠顏色與外框。
// level 是 null（沒標籤或互相矛盾）寫「還沒分級」，與「一般」的文字、外框都不同。
const CLASS = { major: "s3", important: "s2", notice: "s1", normal: "s0" } as const;
const MARK: Record<"major" | "important" | "notice" | "normal", IconComponent | null> = {
  major: SeverityMajor,
  important: SeverityImportant,
  notice: null,
  normal: null,
};

export function SeverityBadge({ severity }: { severity: SeverityView }): ReactNode {
  const level = severity.level;
  if (level === null) {
    return (
      <span className="sev unrated" data-severity="unrated">
        <Icon of={SeverityUnrated} size={14} /> 還沒分級
      </span>
    );
  }
  const mark = MARK[level];
  return (
    <span className={`sev ${CLASS[level]}`} data-severity={level}>
      {mark === null ? null : (
        <>
          <Icon of={mark} size={14} />{" "}
        </>
      )}
      {SEVERITY[level].name}
    </span>
  );
}
