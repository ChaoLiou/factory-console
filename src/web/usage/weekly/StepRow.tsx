import { UnstyledButton } from "@mantine/core";
import type { ReactNode } from "react";
import type { Seg, WeeklyStep } from "../../../shared/model.ts";
import { segClass, soClass } from "./format.ts";
import { TracePanel, traceSummary } from "./TracePanel.tsx";

export function Segs({ segs }: { segs: Seg[] }): ReactNode {
  return (
    <>
      {segs.map((s, i) => {
        const c = segClass(s);
        return c === "" ? <span key={i}>{s.t}</span> : <span key={i} className={c}>{s.t}</span>;
      })}
    </>
  );
}

// 一步固定兩行：第一行看到什麼（加追查展開鈕），第二行標準與所以。
export function StepRow({
  n,
  openKey,
  step,
  open,
  onToggle,
  repo,
}: {
  n: number;
  openKey: string;
  step: WeeklyStep;
  open: boolean;
  onToggle: (key: string) => void;
  repo: string;
}): ReactNode {
  const panelId = `wk-${openKey.replace(/[^A-Za-z0-9_-]/g, "-")}`;
  return (
    <div role="listitem" className="wk-step" data-step={step.key}>
      <div className="wk-l1">
        <span className="wk-sn">{n}</span>
        <span className="wk-look">
          <Segs segs={step.seen} />
        </span>
        <UnstyledButton className="wk-lnk" aria-expanded={open} aria-controls={panelId} onClick={() => onToggle(openKey)}>
          {traceSummary(step.trace)}
        </UnstyledButton>
      </div>
      <div className="wk-l2">
        <span className="wk-std">{step.standard === "" ? "" : `標準 ${step.standard}`}</span>
        <span className={soClass(step.so.verdict)}>{step.so.text === "" ? "" : `所以 ${step.so.text}`}</span>
      </div>
      {open ? <TracePanel id={panelId} trace={step.trace} repo={repo} /> : null}
    </div>
  );
}
