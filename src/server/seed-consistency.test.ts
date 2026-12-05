import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { Station, StationView, Task } from "../shared/model.ts";
import { createApp } from "./app.ts";
import { createLineContext } from "./main.ts";
import { createSeedSource } from "./source/seed.ts";

// 初始資料裡每一輪動作紀錄所屬的站，都要是控制台自己算出來「走過」的站。
// 只讀 /api/tasks 的 visited 與 trace，不重算「走過」。
const ROOT = resolve(import.meta.dirname, "..", "..");
const TRACE_DIR = join(ROOT, "seed", "traces");
const PORT = 4871;
const NOT_FOUND = "找不到";

async function fetchTasks(): Promise<Task[]> {
  const app = createApp({
    port: PORT,
    repo: "a/b",
    source: "seed",
    hasCredential: () => false,
    webRoot: "/nonexistent",
    reader: createSeedSource(join(ROOT, "seed")),
    line: createLineContext({ source: "seed", local_path: ROOT }, ROOT),
  });
  const res = await app.request("/api/tasks", { headers: { Host: `127.0.0.1:${PORT}` } });
  return ((await res.json()) as { tasks: Task[] }).tasks;
}

// spanId → 檔名。壞檔略過；八站以外的 skill 不在這裡過濾。
function spanFiles(dir: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    let doc: unknown;
    try {
      doc = JSON.parse(readFileSync(join(dir, name), "utf8"));
    } catch {
      continue;
    }
    const rs = (doc as { resourceSpans?: { scopeSpans?: { spans?: { spanId?: unknown }[] }[] }[] })?.resourceSpans;
    for (const r of Array.isArray(rs) ? rs : [])
      for (const s of Array.isArray(r?.scopeSpans) ? r.scopeSpans : [])
        for (const sp of Array.isArray(s?.spans) ? s.spans : [])
          if (typeof sp?.spanId === "string" && !map.has(sp.spanId)) map.set(sp.spanId, name);
  }
  return map;
}

// 對每一筆任務、每一站：trace 有值而 visited 為假就回報。不重算 visited。
export function findInconsistencies(
  tasks: Task[],
  files: Map<string, string>,
): { checked: number; problems: string[] } {
  let checked = 0;
  const problems: string[] = [];
  for (const t of tasks) {
    for (const s of t.line.stations) {
      if (s.trace === null) continue;
      checked += s.trace.rounds.length;
      if (s.visited) continue;
      for (const r of s.trace.rounds) {
        const file = files.get(r.id) ?? NOT_FOUND;
        problems.push(`#${t.number} ${s.station}站有動作紀錄，但這筆任務沒走過${s.station}站（${file}）`);
      }
    }
  }
  return { checked, problems };
}

describe("seed/traces 與走過的站一致", () => {
  it("初始資料每一輪動作紀錄都落在走過的站", async () => {
    expect(() => readdirSync(TRACE_DIR), `讀不到目錄 ${TRACE_DIR}`).not.toThrow();
    const { checked, problems } = findInconsistencies(await fetchTasks(), spanFiles(TRACE_DIR));
    expect(checked).toBeGreaterThan(0);
    expect(problems).toEqual([]);
  });

  it("合成的不一致會被抓到，訊息含任務編號、站名、檔名", () => {
    const view = (station: Station, visited: boolean, ids: string[]): StationView =>
      ({
        station,
        visited,
        trace: ids.length ? { rounds: ids.map((id) => ({ id })) } : null,
      }) as unknown as StationView;
    const task = {
      number: 101,
      line: { stations: [view("分辨", true, []), view("實作", false, ["x1"])] },
    } as unknown as Task;
    const { checked, problems } = findInconsistencies(
      [task],
      new Map([["x1", "t101-implement-many-rounds.json"]]),
    );
    expect(checked).toBe(1);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("#101");
    expect(problems[0]).toContain("實作");
    expect(problems[0]).toContain("t101-implement-many-rounds.json");
    const lost = findInconsistencies([task], new Map());
    expect(lost.problems[0]).toContain(NOT_FOUND);
  });
});
