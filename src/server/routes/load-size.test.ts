import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { LoadEvent, Task } from "../../shared/model.ts";
import { createApp } from "../app.ts";
import { loadDispatchTable } from "../line/table.ts";
import type { RoundRead, TraceIndex } from "../local/traces.ts";
import { createSeedSource } from "../source/seed.ts";
import type { IssueRef, ReadSource } from "../source/types.ts";

const ROOT = resolve(import.meta.dirname, "..", "..", "..");
const PORT = 4873;
const HOST = `127.0.0.1:${PORT}`;
const table = loadDispatchTable(ROOT);

// 上限寫死。2 MB 是 #1050 要守的線：超過就表示已關任務的完整版又被送出去了。
const LIMIT_BYTES = 2 * 1024 * 1024;
const TOTAL = 496;
const OPEN = 10;

const issue = (number: number): IssueRef => ({
  number,
  title: `任務 ${number}`,
  body: "",
  state: number <= OPEN ? "open" : "closed",
  labels: number <= OPEN ? ["fac-ready"] : [],
  created_at: "2026-01-01T00:00:00Z",
});

const bigRound = (n: number): RoundRead => ({
  id: `r${n}`,
  started_at: "2026-01-02T00:00:00Z",
  result: "success",
  turns: 3,
  model: "m",
  tokens: 10,
  cost: 0.1,
  blocked: 0,
  duration_ms: 1000,
  tools: Array.from({ length: 40 }, (_, i) => ({
    name: "Bash",
    input: "x".repeat(300),
    input_truncated: true,
    started_at: `2026-01-02T00:00:${String(i % 60).padStart(2, "0")}Z`,
    denied: false,
    failed: false,
  })),
});

const traces = (): TraceIndex => ({ get: (task) => [bigRound(task)] });

function app() {
  const base = createSeedSource(join(ROOT, "seed"));
  const issues = Array.from({ length: TOTAL }, (_, i) => issue(i + 1));
  const reader = {
    ...base,
    listTasks: async () => issues,
    listPulls: async () => [],
    listSpecFiles: async () => [],
    getTimeline: async () => [],
    getRelations: async () => ({ sub_issues: [], blocked_by: [], mentioned_by: [] }),
  } as ReadSource;
  return createApp({
    port: PORT,
    repo: "a/b",
    source: "seed",
    hasCredential: () => false,
    webRoot: "/nonexistent",
    now: () => "2026-02-01T00:00:00Z",
    reader,
    line: { table, account: "seed-owner", dispatchRecords: () => ({}), traces },
  });
}

async function readyLine(): Promise<{ bytes: number; tasks: Task[] }> {
  const res = await app().request("/api/load", { headers: { Host: HOST } });
  const lines = (await res.text()).split("\n").filter((l) => l !== "");
  for (const l of lines) {
    const e = JSON.parse(l) as LoadEvent;
    if (e.type === "ready") return { bytes: new TextEncoder().encode(l).length, tasks: e.tasks };
  }
  throw new Error("沒有 ready");
}

describe("GET /api/load：精簡版", () => {
  it("ready 事件的大小在上限內", async () => {
    const { bytes, tasks } = await readyLine();
    expect(tasks).toHaveLength(TOTAL);
    expect(bytes, `ready 事件 ${bytes} 位元組，上限 ${LIMIT_BYTES} 位元組`).toBeLessThanOrEqual(LIMIT_BYTES);
  });

  it("已關的任務是精簡版，開著的不是", async () => {
    const { tasks } = await readyLine();
    for (const t of tasks) {
      if (t.state === "closed") {
        expect(t.slim).toBe(true);
        expect(t.line.stations).toEqual([]);
        expect(t.line.edges).toEqual([]);
        expect(t.line.summary).toBeDefined();
      } else {
        expect(t.slim).toBeUndefined();
        expect(t.line.summary).toBeUndefined();
        expect(t.line.stations.length).toBeGreaterThan(0);
      }
    }
  });
});
