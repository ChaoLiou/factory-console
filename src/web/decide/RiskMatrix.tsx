import { Text as MText } from "@mantine/core";
import type { ReactNode } from "react";
import { SEVERITY, SEVERITY_LEVELS, type SeverityLevel, type SeverityView } from "../../shared/severity.ts";

// 兩軸四格的小圖：橫軸影響範圍，縱軸可復原性。只亮任務等級對到的那一格。
// 等級由分辨站標在任務上，這裡只讀、不判。沒有等級四格都不亮。
const ROWS: SeverityLevel[][] = [
  SEVERITY_LEVELS.filter((l) => SEVERITY[l].reversibility === "好撤銷"),
  SEVERITY_LEVELS.filter((l) => SEVERITY[l].reversibility === "難撤銷"),
];

export function RiskMatrix({ severity }: { severity: SeverityView }): ReactNode {
  return (
    <section className="risk-matrix" data-block="risk-matrix" aria-label="等級">
      <div className="risk-matrix-grid" role="group" aria-label="影響範圍與可復原性">
        {ROWS.flat().map((level) => (
          <div
            key={level}
            className="risk-cell"
            data-cell={level}
            data-lit={severity.level === level ? "true" : "false"}
          >
            <span className="risk-cell-name">{SEVERITY[level].name}</span>
            <span className="risk-cell-axes">
              {SEVERITY[level].scope} · {SEVERITY[level].reversibility}
            </span>
          </div>
        ))}
      </div>
      {severity.level === null ? (
        <MText size="sm" className="risk-matrix-note">
          還沒分級
        </MText>
      ) : null}
    </section>
  );
}
