import type { WaitingItem } from "../../shared/model.ts";
import type { SpecFile } from "../source/types.ts";

// design B3「等廠主」那張表的前四列。kind 是手機首頁決定卡片連到哪裡的依據：
// 不認得的標籤一律是 other，卡片寫「回電腦做」，沒有按鈕。
const LABEL_WAITING: Record<string, { text: string; kind: WaitingItem["kind"] }> = {
  "fac-needs-info": { text: "回答分辨站的提問", kind: "triage-question" },
  "fac-needs-decision": { text: "決定送回分辨或判定不做", kind: "other" },
  "fac-evidence": { text: "看證據，然後合併或退回", kind: "other" },
  "fac-wont-do": { text: "關掉任務", kind: "other" },
};

const GATES = ["requirements", "design", "tasks"] as const;

interface Approvals {
  [gate: string]: { generated?: unknown; approved?: unknown } | undefined;
}

// 第五列：規格有一道 generated 為 true、approved 為 false。用 spec.json 的 issue 找任務。
function specGateWaiting(taskNumber: number, specs: SpecFile[]): WaitingItem[] {
  const out: WaitingItem[] = [];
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
      if (a?.generated === true && a.approved === false) out.push({ kind: "spec-gate", text: `核准或退回 ${gate}`, gate });
    }
  }
  return out;
}

// 只有開著的任務在等廠主。關掉的任務列在「關掉的」。
export function computeWaitingItems(
  task: { number: number; state: "open" | "closed" },
  statusLabels: string[],
  specs: SpecFile[],
): WaitingItem[] {
  if (task.state !== "open") return [];
  const out: WaitingItem[] = [];
  for (const l of statusLabels) {
    const w = LABEL_WAITING[l];
    if (w) out.push({ kind: w.kind, text: w.text });
  }
  out.push(...specGateWaiting(task.number, specs));
  return out;
}

// Line.waiting 與 Line.waiting_items 從同一份產出，所以同長同序。
export function computeWaiting(
  task: { number: number; state: "open" | "closed" },
  statusLabels: string[],
  specs: SpecFile[],
): string[] {
  return computeWaitingItems(task, statusLabels, specs).map((i) => i.text);
}
