import type { ReactNode } from "react";
import type { Task } from "../../shared/model.ts";
import { SEVERITY, type SeverityLevel } from "../../shared/severity.ts";
import { Icon } from "../icons/Icon.tsx";
import { SeverityImportant, SeverityMajor, SeverityUnrated, type IconComponent } from "../icons/index.ts";
import { ageOf, ageShort } from "../state/AgeBadge.tsx";
import { StateIcon } from "../state/StateIcon.tsx";

// 色條的 class。圖例用同一份。
export const BAR: Record<SeverityLevel | "unrated", string> = {
  major: "bar-major",
  important: "bar-important",
  notice: "bar-notice",
  normal: "bar-normal",
  unrated: "bar-unrated",
};

// 等級圖示：重大實心三角、重要空心三角、還沒分級問號圈。留意與一般沒有圖示。
const MARK: Record<SeverityLevel | "unrated", IconComponent | null> = {
  major: SeverityMajor,
  important: SeverityImportant,
  notice: null,
  normal: null,
  unrated: SeverityUnrated,
};

// 產線圖框裡的任務卡。整張是連到詳細頁的連結。
// 左邊 4px 色條是等級；第一行：狀態圖示、#編號、等級圖示、等待時間；之後是標題（CSS 兩行截斷）。
export function MapCard({ task, now, flash = false }: { task: Task; now: string; flash?: boolean }): ReactNode {
  const place = task.place;
  const level = task.severity.level ?? "unrated";
  const mark = MARK[level];
  const levelName = task.severity.level === null ? "還沒分級" : SEVERITY[task.severity.level].name;
  const full = `#${task.number} ${task.title}`;
  return (
    <a
      className={`map-card ${BAR[level]}${place === null ? "" : ` ${place.state}`}${flash ? " flash" : ""}`}
      {...(flash ? { "data-flash": "" } : {})}
      href={`#/task/${task.number}`}
      title={full}
      aria-label={`${full}，${levelName}`}
    >
      <span className="mc-head">
        {place === null ? null : <StateIcon state={place.state} compact />}
        <span className="mc-no">#{task.number}</span>
        {mark === null ? null : (
          <span className="mc-sev" data-severity={level}>
            <Icon of={mark} size={14} />
          </span>
        )}
        {place?.state === "waiting" ? (
          <span className={`mc-age age-${ageOf(now, place.since).tone}`}>{ageShort(now, place.since)}</span>
        ) : null}
      </span>
      <span className="mc-title">{task.title}</span>
    </a>
  );
}
