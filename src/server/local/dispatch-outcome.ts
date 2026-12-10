import { existsSync } from "node:fs";
import { readJsonCached } from "./fs-cache.ts";
import { join } from "node:path";

// 派工工人結束後寫的結果。以任務編號為鍵，只留位置推導要的兩欄。
export interface DispatchOutcome {
  signature: string;
  result: string;
}

const SPEC_STAGES = ["requirements", "design", "tasks"] as const;

interface SpecLike {
  phase?: unknown;
  approvals?: unknown;
}

// 照 dispatch.py 的 signature()：沒有 spec 是標籤本身，有就是 `標籤|phase|三道記號`。
export function composeSignature(label: string, spec: SpecLike | undefined): string {
  if (!spec) return label;
  const approvals = (typeof spec.approvals === "object" && spec.approvals !== null ? spec.approvals : {}) as Record<
    string,
    { generated?: unknown; approved?: unknown } | undefined
  >;
  const marks = SPEC_STAGES.map((s) => (approvals[s]?.generated ? "g" : "-") + (approvals[s]?.approved ? "a" : "-")).join("");
  return `${label}|${typeof spec.phase === "string" ? spec.phase : ""}|${marks}`;
}

// seed 模式讀 seed/ 底下的對應檔案，其他讀 local_path 底下的。
export function dispatchOutcomePath(o: { source: "github" | "seed"; local_path: string; seedDir: string }): string {
  return o.source === "seed"
    ? join(o.seedDir, "dispatch-outcome.json")
    : join(o.local_path, ".factory", "dispatch-outcome.json");
}

// 檔案不在或壞掉回空的，不丟錯。每一次呼叫重讀。
export function readDispatchOutcome(path: string): Record<number, DispatchOutcome> {
  if (!existsSync(path)) return {};
  let data: unknown;
  try {
    data = readJsonCached(path);
  } catch {
    return {};
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return {};
  const out: Record<number, DispatchOutcome> = {};
  for (const [key, value] of Object.entries(data)) {
    if (!/^\d+$/.test(key) || typeof value !== "object" || value === null) continue;
    const { signature, result } = value as { signature?: unknown; result?: unknown };
    if (typeof signature !== "string" || typeof result !== "string") continue;
    out[Number(key)] = { signature, result };
  }
  return out;
}
