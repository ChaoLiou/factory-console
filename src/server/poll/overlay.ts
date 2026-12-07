import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReadSource, SpecFile, TimelineEvent } from "../source/types.ts";

// 預覽用：seed 模式的 /api/poll 照 step 與 seed-script 造「變了」「讀不到」。
// 規則見 specs/pipeline-standing/design.md 6.1。只有 source 是 seed 時才會被呼叫。

export interface Change {
  // close_spec_gates：true 時，spec.json 的 issue 是這一筆的規格，generated 的那幾道都當作已核准。
  issues: { number: number; labels?: string[]; timeline_add?: TimelineEvent[]; close_spec_gates?: boolean }[];
}

type Item = { kind: "ok" } | { kind: "fail" } | { kind: "change"; name: string };

export type SeedOutcome = { fail: true } | { fail: false; change?: Change };

const NAME = /^[a-z0-9-]+$/;
const NONE: SeedOutcome = { fail: false };

function parseItems(raw: string): Item[] | undefined {
  const items: Item[] = [];
  for (const part of raw.split(",")) {
    if (part === "ok") items.push({ kind: "ok" });
    else if (part === "fail") items.push({ kind: "fail" });
    else if (part.startsWith("change:") && NAME.test(part.slice(7))) items.push({ kind: "change", name: part.slice(7) });
    else return undefined;
  }
  return items;
}

// 讀 seed/poll/<名稱>.json。不存在、壞掉、形狀不對都回 undefined。
function loadChange(seedDir: string, name: string): Change | undefined {
  try {
    const parsed: unknown = JSON.parse(readFileSync(join(seedDir, "poll", `${name}.json`), "utf8"));
    const issues = (parsed as { issues?: unknown } | null)?.issues;
    if (!Array.isArray(issues)) return undefined;
    for (const i of issues) {
      if (typeof i !== "object" || i === null || !Number.isInteger((i as { number?: unknown }).number)) return undefined;
      const { labels, timeline_add, close_spec_gates } = i as { labels?: unknown; timeline_add?: unknown; close_spec_gates?: unknown };
      if (close_spec_gates !== undefined && typeof close_spec_gates !== "boolean") return undefined;
      if (labels !== undefined && !(Array.isArray(labels) && labels.every((l) => typeof l === "string"))) return undefined;
      if (timeline_add !== undefined && !Array.isArray(timeline_add)) return undefined;
    }
    return parsed as Change;
  } catch {
    return undefined;
  }
}

// 第 step 次怎麼回。任何一處不合法（項目、名稱、變化檔、step），整個 seed-script 當沒帶。
export function resolveSeedScript(seedDir: string, rawScript: string | undefined, rawStep: string | undefined): SeedOutcome {
  if (!rawScript || !rawStep || !/^[1-9]\d*$/.test(rawStep)) return NONE;
  const items = parseItems(rawScript);
  if (!items) return NONE;
  const changes = new Map<string, Change>();
  for (const it of items) {
    if (it.kind !== "change" || changes.has(it.name)) continue;
    const c = loadChange(seedDir, it.name);
    if (!c) return NONE;
    changes.set(it.name, c);
  }

  const step = Math.min(Number(rawStep), items.length);
  if (items[step - 1]?.kind === "fail") return { fail: true };
  // 變化是累積的：看第 1 到 step 項裡最後一個 change。fail 不影響。
  for (let k = step - 1; k >= 0; k--) {
    const it = items[k];
    if (it?.kind === "change") return { fail: false, change: changes.get(it.name) as Change };
  }
  return NONE;
}

// 把 spec.json 裡 generated 的那幾道改成已核准。不是 spec.json、壞掉、issue 不在名單裡的原樣回。
function closeGates(files: SpecFile[], numbers: Set<number>): SpecFile[] {
  if (numbers.size === 0) return files;
  return files.map((f) => {
    if (!/^specs\/[^/]+\/spec\.json$/.test(f.path)) return f;
    try {
      const json = JSON.parse(f.content) as { issue?: unknown; approvals?: Record<string, { generated?: unknown; approved?: unknown } | undefined> };
      if (typeof json.issue !== "number" || !numbers.has(json.issue) || typeof json.approvals !== "object" || json.approvals === null) return f;
      for (const a of Object.values(json.approvals)) if (a?.generated === true) a.approved = true;
      const content = JSON.stringify(json, null, 2);
      return { ...f, content, sha: createHash("sha1").update(content).digest("hex") };
    } catch {
      return f;
    }
  });
}

// 照 seed 讀，再套變化：labels 取代標籤，timeline_add 接在時間線最後，close_spec_gates 關掉規格關卡。沒列到的任務不動。
export function applyChange(reader: ReadSource, change: Change): ReadSource {
  const byNumber = new Map(change.issues.map((i) => [i.number, i]));
  const closing = new Set(change.issues.filter((i) => i.close_spec_gates).map((i) => i.number));
  const light = reader.listSpecFilesLight?.bind(reader);
  return {
    ...reader,
    async listSpecFiles(onProgress) {
      return closeGates(await reader.listSpecFiles(onProgress), closing);
    },
    ...(light ? { listSpecFilesLight: async (known: ReadonlyMap<string, string>) => closeGates(await light(known), closing) } : {}),
    async listTasks() {
      return (await reader.listTasks()).map((t) => {
        const c = byNumber.get(t.number);
        return c?.labels ? { ...t, labels: [...c.labels] } : t;
      });
    },
    async getTimeline(number) {
      const base = await reader.getTimeline(number);
      const add = byNumber.get(number)?.timeline_add;
      return add ? [...base, ...add] : base;
    },
  };
}
