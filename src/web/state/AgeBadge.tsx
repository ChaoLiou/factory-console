import type { ReactNode } from "react";

export type AgeTone = "dark" | "orange" | "gray";

const HOUR = 3600_000;
const DAY = 24 * HOUR;

// 等了多久只用 now - since。不讀瀏覽器的時鐘。
// 一天以上深色、4 小時以上淺橘、其他灰。since 是 null 或讀不懂就是不知道。
export function ageOf(now: string, since: string | null): { tone: AgeTone; text: string } {
  const a = Date.parse(now);
  const b = since === null ? Number.NaN : Date.parse(since);
  if (Number.isNaN(a) || Number.isNaN(b)) return { tone: "gray", text: "不知道等多久" };
  const ms = Math.max(0, a - b);
  const tone: AgeTone = ms >= DAY ? "dark" : ms >= 4 * HOUR ? "orange" : "gray";
  if (ms >= DAY) {
    const days = Math.floor(ms / DAY);
    const hours = Math.floor((ms % DAY) / HOUR);
    return { tone, text: hours === 0 ? `已等 ${days} 天` : `已等 ${days} 天 ${hours} 小時` };
  }
  if (ms >= HOUR) return { tone, text: `已等 ${Math.floor(ms / HOUR)} 小時` };
  return { tone, text: `已等 ${Math.floor(ms / 60_000)} 分鐘` };
}

// 產線圖卡片用的短字：≥1 天「N天」、≥1 小時「N時」、其他「N分」，讀不懂「?」。
export function ageShort(now: string, since: string | null): string {
  const a = Date.parse(now);
  const b = since === null ? Number.NaN : Date.parse(since);
  if (Number.isNaN(a) || Number.isNaN(b)) return "?";
  const ms = Math.max(0, a - b);
  if (ms >= DAY) return `${Math.floor(ms / DAY)}天`;
  if (ms >= HOUR) return `${Math.floor(ms / HOUR)}時`;
  return `${Math.floor(ms / 60_000)}分`;
}

export function AgeBadge({ now, since }: { now: string; since: string | null }): ReactNode {
  const { tone, text } = ageOf(now, since);
  return <span className={`age-badge age-${tone}`}>{text}</span>;
}
