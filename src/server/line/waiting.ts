import type { SpecFile } from "../source/types.ts";

// design B3「等廠主」那張表的前四列。
const LABEL_WAITING: Record<string, string> = {
  "fac-needs-info": "回答分辨站的提問",
  "fac-needs-decision": "決定送回分辨或判定不做",
  "fac-evidence": "看證據，然後合併或退回",
  "fac-wont-do": "關掉任務",
};

const GATES = ["requirements", "design", "tasks"] as const;

interface Approvals {
  [gate: string]: { generated?: unknown; approved?: unknown } | undefined;
}

// 第五列：規格有一道 generated 為 true、approved 為 false。用 spec.json 的 issue 找任務。
function specGateWaiting(taskNumber: number, specs: SpecFile[]): string[] {
  const out: string[] = [];
  for (const f of specs) {
    if (!/^specs\/[^/]+\/spec\.json$/.test(f.path)) continue;
    let json: { issue?: unknown; approvals?: Approvals };
    try {
      json = JSON.parse(f.content) as typeof json;
    } catch {
      continue;
    }
    if (json.issue !== taskNumber || typeof json.approvals !== "object" || json.approvals === null) continue;
    for (const gate of GATES) {
      const a = json.approvals[gate];
      if (a?.generated === true && a.approved === false) out.push(`核准或退回 ${gate}`);
    }
  }
  return out;
}

// 只有開著的任務在等廠主。關掉的任務列在「關掉的」。
export function computeWaiting(
  task: { number: number; state: "open" | "closed" },
  statusLabels: string[],
  specs: SpecFile[],
): string[] {
  if (task.state !== "open") return [];
  const out: string[] = [];
  for (const l of statusLabels) {
    const w = LABEL_WAITING[l];
    if (w) out.push(w);
  }
  out.push(...specGateWaiting(task.number, specs));
  return out;
}
