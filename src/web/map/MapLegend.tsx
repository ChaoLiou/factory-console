import type { ReactNode } from "react";
import { StateIcon } from "../state/StateIcon.tsx";
import { BAR } from "./MapCard.tsx";

const LEVELS = [
  { key: "major", name: "重大" },
  { key: "important", name: "重要" },
  { key: "notice", name: "留意" },
  { key: "normal", name: "一般" },
  { key: "unrated", name: "未分級" },
] as const;

// 圖下方的一排圖例：五種狀態、五種等級色條。
export function MapLegend(): ReactNode {
  return (
    <div className="map-legend">
      <span className="legend-group">
        <StateIcon state="running" />
        <StateIcon state="waiting" />
        <StateIcon state="queued" />
        <StateIcon state="holding" />
        <StateIcon state="unlinked" />
      </span>
      <span className="legend-group">
        {LEVELS.map((l) => (
          <span key={l.key} className="legend-item">
            <span className={`legend-bar ${BAR[l.key]}`} aria-hidden="true" />
            {l.name}
          </span>
        ))}
      </span>
    </div>
  );
}
