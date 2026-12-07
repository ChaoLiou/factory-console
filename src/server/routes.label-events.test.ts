import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { Task } from "../shared/model.ts";
import { createApp } from "./app.ts";
import { loadDispatchTable, tableFromEntries } from "./line/table.ts";
import { createSeedSource } from "./source/seed.ts";
import type { ReadSource, TimelineEvent } from "./source/types.ts";

const ROOT = resolve(import.meta.dirname, "..", "..");
const PORT = 4871;
const HOST = `127.0.0.1:${PORT}`;
const real = loadDispatchTable(ROOT);
// 真的派工表裡三個停靠點都歸分辨站，沒有標籤不屬於任何一站。
// 所以多放一個沒有 skill、也不在 KNOWN_STOPS 的狀態標籤，造出「不屬於任何一站」。
const ORPHAN = "fac-parked";
const table = tableFromEntries({ ...real.entries, [ORPHAN]: [null, "測試用"] });

function make(timeline: TimelineEvent[]) {
  const base = createSeedSource(join(ROOT, "seed"));
  const reader = {
    ...base,
    listTasks: async () => [
      { number: 5, title: "範例", body: "", state: "open" as const, labels: ["fac-needs-info"], created_at: "2026-01-01T00:00:00Z" },
    ],
    getTimeline: async () => timeline,
  } as ReadSource;
  return createApp({
    port: PORT,
    repo: "a/b",
    source: "seed",
    hasCredential: () => false,
    webRoot: "/nonexistent",
    reader,
    line: { table, account: "seed-owner", dispatchRecords: () => ({}), traces: () => ({ get: () => [] }) },
  });
}

async function taskOf(timeline: TimelineEvent[]): Promise<Task> {
  const res = await make(timeline).request("/api/tasks", { headers: { Host: HOST } });
  const { tasks } = (await res.json()) as { tasks: Task[] };
  return tasks[0] as Task;
}

describe("Task.label_events", () => {
  it("含不屬於任何一站的停靠點標籤事件，各站的事件是它的子集，由舊到新", async () => {
    const timeline: TimelineEvent[] = [
      { type: "labeled", label: ORPHAN, at: "2026-01-02T00:00:00Z", actor: "bot" },
      { type: "labeled", label: "fac-triage", at: "2026-01-01T00:00:00Z", actor: "owner" },
      { type: "unlabeled", label: "fac-triage", at: "2026-01-02T00:00:00Z", actor: "bot" },
    ];
    const t = await taskOf(timeline);
    expect(t.label_events.map((e) => `${e.action}:${e.label}`)).toEqual([
      "labeled:fac-triage",
      `labeled:${ORPHAN}`,
      "unlabeled:fac-triage",
    ]);
    expect(t.label_events[0]).toEqual({ label: "fac-triage", action: "labeled", at: "2026-01-01T00:00:00Z", actor: "owner" });
    const inStations = t.line.stations.flatMap((s) => s.label_events);
    expect(inStations.some((e) => e.label === ORPHAN)).toBe(false);
    expect(inStations.length).toBe(2);
    for (const e of inStations) expect(t.label_events).toContainEqual(e);
  });

  it("沒有事件是空陣列，不是 undefined", async () => {
    const t = await taskOf([]);
    expect(t.label_events).toEqual([]);
  });
});
