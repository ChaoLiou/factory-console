// 「待決定」與「新到」的判斷。純函式：不讀時鐘、不碰網路、不存。
import type { Task } from "./model.ts";

export type GateName = "規格關卡" | "審查關卡" | "驗證關卡" | "補資訊" | "待決定";

export interface PendingGate {
  number: number;
  title: string;
  gate: GateName;
  key: string; // `${number}:${gate}`
}

// 回這筆任務落在哪幾格，順序照 design.md 6.1 的表由上到下。
function gatesOf(task: Task): GateName[] {
  const labels = task.status_labels;
  const out: GateName[] = [];
  if (labels.includes("fac-needs-spec")) out.push("規格關卡");
  if (labels.includes("fac-in-pr") && (labels.includes("fac-review-clean") || labels.includes("fac-review-flagged"))) {
    out.push("審查關卡");
  }
  if (labels.includes("fac-evidence")) out.push("驗證關卡");
  if (labels.includes("fac-needs-info")) out.push("補資訊");
  if (labels.includes("fac-needs-decision")) out.push("待決定");
  return out;
}

// 任務編號由小到大，同編號照表由上到下。
export function pendingGates(tasks: readonly Task[]): PendingGate[] {
  const out: PendingGate[] = [];
  for (const t of [...tasks].sort((a, b) => a.number - b.number)) {
    if (t.state !== "open") continue;
    for (const gate of gatesOf(t)) {
      out.push({ number: t.number, title: t.title, gate, key: `${t.number}:${gate}` });
    }
  }
  return out;
}

// 不改 known。加進集合是呼叫端的事。
export function arrivals(pending: readonly PendingGate[], known: ReadonlySet<string>): PendingGate[] {
  return pending.filter((p) => !known.has(p.key));
}
