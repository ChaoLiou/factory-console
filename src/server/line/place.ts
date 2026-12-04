import type { Box, DispatchRecord, Line, Place, TaskState } from "../../shared/model.ts";
import { composeSignature, type DispatchOutcome } from "../local/dispatch-outcome.ts";
import type { IssueRef, SpecFile, TimelineEvent } from "../source/types.ts";
import type { DispatchTable } from "./table.ts";

export interface PlaceInput {
  task: IssueRef;
  statusLabels: string[];
  line: Line;
  timeline: TimelineEvent[];
  specs: SpecFile[];
  table: DispatchTable;
  dispatch: DispatchRecord | undefined;
  outcome: DispatchOutcome | undefined;
}

const UI_BRANCH = "ui-branch";
const GATES = ["requirements", "design", "tasks"] as const;

interface SpecJson {
  issue?: unknown;
  phase?: unknown;
  updated_at?: unknown;
  approvals?: Record<string, { generated?: unknown; approved?: unknown } | undefined>;
}

// 這筆任務的 spec.json，用裡面的 issue 欄位對（照 dispatch.py 的 spec_for）。壞掉的當成沒有。
function specFor(number: number, specs: SpecFile[]): SpecJson | undefined {
  const files = specs.filter((f) => /^specs\/[^/]+\/spec\.json$/.test(f.path)).sort((a, b) => a.path.localeCompare(b.path));
  for (const f of files) {
    let json: unknown;
    try {
      json = JSON.parse(f.content);
    } catch {
      continue;
    }
    if (typeof json === "object" && json !== null && (json as SpecJson).issue === number) return json as SpecJson;
  }
  return undefined;
}

function hasOpenGate(spec: SpecJson | undefined): boolean {
  const approvals = spec?.approvals;
  if (typeof approvals !== "object" || approvals === null) return false;
  return GATES.some((g) => approvals[g]?.generated === true && approvals[g]?.approved !== true);
}

function boxOf(i: PlaceInput, label: string | undefined, spec: SpecJson | undefined): Box {
  if (i.line.anomaly) return "異常";
  if (i.task.labels.includes(UI_BRANCH)) return "畫面分支";
  if (label === undefined) return "入口";
  if (label === "fac-needs-spec" && hasOpenGate(spec)) return "規格關卡";
  if (label === "fac-review-flagged") return "審查關卡";
  if (label === "fac-evidence") return "驗證關卡";
  if (label === "fac-needs-info") return "補資訊";
  if (label === "fac-needs-decision") return "待決定";
  if (label === "fac-wont-do") return "不做";
  const node = i.table.nodeOf(label);
  // 表外的標籤歸不到站：沒有地方放，當成異常。
  return node.kind === "station" ? node.station : "異常";
}

// 現在這一輪的簽名。照 dispatch.py 的 current_signature：只有規格站的標籤才帶 spec。
function currentSignature(i: PlaceInput, label: string | undefined, spec: SpecJson | undefined): string {
  const useSpec = label !== undefined && i.table.entries[label]?.[0] === "fac-spec";
  return composeSignature(label ?? "（沒有）", useSpec ? spec : undefined);
}

function lastLabeled(timeline: TimelineEvent[], label: string): string | null {
  let best: string | null = null;
  for (const e of timeline) {
    if (e.type !== "labeled" || e.label !== label) continue;
    if (best === null || Date.parse(e.at) >= Date.parse(best)) best = e.at;
  }
  return best;
}

function later(a: string | null, b: string | null): string | null {
  if (a === null) return b;
  if (b === null) return a;
  return Date.parse(b) > Date.parse(a) ? b : a;
}

function sinceOf(i: PlaceInput, box: Box, label: string | undefined, state: TaskState, spec: SpecJson | undefined): string | null {
  if (box === "異常") return null;
  const base = label !== undefined ? lastLabeled(i.timeline, label) : lastLabeled(i.timeline, UI_BRANCH);
  if (state === "waiting" && box === "規格關卡") {
    const updated = typeof spec?.updated_at === "string" && !Number.isNaN(Date.parse(spec.updated_at)) ? spec.updated_at : null;
    return later(base, updated);
  }
  return base;
}

const GATE_BOXES: Box[] = ["規格關卡", "審查關卡", "驗證關卡", "畫面分支"];

// design B1：任務在圖上的位置。關掉的任務是 null。
export function derivePlace(i: PlaceInput): Place | null {
  if (i.task.state !== "open") return null;
  const label = i.statusLabels.length === 1 ? i.statusLabels[0] : undefined;
  const spec = specFor(i.task.number, i.specs);
  const box = boxOf(i, label, spec);

  let state: TaskState;
  const oneLabel = i.statusLabels.length <= 1;
  const sig = currentSignature(i, label, spec);
  if (oneLabel && i.dispatch?.raw === sig && i.outcome?.signature !== sig) state = "running";
  else if (i.line.waiting.length > 0 || GATE_BOXES.includes(box)) state = "waiting";
  else state = "queued";

  return { box, state, since: sinceOf(i, box, label, state, spec) };
}
