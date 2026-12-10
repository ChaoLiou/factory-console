import { existsSync } from "node:fs";
import { readJsonCached } from "./fs-cache.ts";
import { join } from "node:path";

// 對到 design 第 7 節的 DispatchRecord。
export interface DispatchRecord {
  raw: string;
  label?: string;
  phase?: string;
  marks?: string;
}

const LABEL_RE = /^[a-z][a-z0-9-]*$/;
const PHASE_RE = /^[a-z0-9-]*$/;
// 三道，每一道兩格：generated 是 g 或 -，approved 是 a 或 -。
const MARKS_RE = /^[g-][a-][g-][a-][g-][a-]$/;

// 照 dispatch.py 的 signature()：`<標籤>` 或 `<標籤>|<phase>|<三道記號>`。
// 拆不開就只留原始簽名。
export function parseSignature(raw: string): DispatchRecord {
  if (LABEL_RE.test(raw)) return { raw, label: raw };
  const parts = raw.split("|");
  const [label, phase, marks] = parts;
  if (
    parts.length === 3 &&
    label !== undefined &&
    phase !== undefined &&
    marks !== undefined &&
    LABEL_RE.test(label) &&
    PHASE_RE.test(phase) &&
    MARKS_RE.test(marks)
  ) {
    return { raw, label, phase, marks };
  }
  return { raw };
}

// seed 模式讀 seed/ 底下的對應檔案，其他讀 local_path 底下的。
export function dispatchStatePath(o: { source: "github" | "seed"; local_path: string; seedDir: string }): string {
  return o.source === "seed"
    ? join(o.seedDir, "dispatch-state.json")
    : join(o.local_path, ".factory", "dispatch-state.json");
}

// 以任務編號為鍵。檔案不存在或壞掉都回空，畫面照樣畫。每一次呼叫重讀。
export function readDispatchState(path: string): Record<number, DispatchRecord> {
  if (!existsSync(path)) return {};
  let data: unknown;
  try {
    data = readJsonCached(path);
  } catch {
    return {};
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return {};
  const out: Record<number, DispatchRecord> = {};
  for (const [key, value] of Object.entries(data)) {
    if (!/^\d+$/.test(key) || typeof value !== "string") continue;
    out[Number(key)] = parseSignature(value);
  }
  return out;
}
