import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { Task } from "../../shared/model.ts";
import { createApp } from "../../server/app.ts";
import { readSeedContainers } from "../../server/docker/seed.ts";
import { loadDispatchTable } from "../../server/line/table.ts";
import { dispatchOutcomePath, readDispatchOutcome } from "../../server/local/dispatch-outcome.ts";
import { dispatchStatePath, readDispatchState } from "../../server/local/dispatch-state.ts";
import { createSeedSource } from "../../server/source/seed.ts";
import { tasksInBox } from "../map/PipelineMap.tsx";
import { computeCells } from "./cells.ts";

// 預覽要錄的情境，seed 都要有。筆數不寫死，只確認每一種都大於 0。
const ROOT = resolve(import.meta.dirname, "..", "..", "..");
const seedDir = join(ROOT, "seed");
const HOST = "127.0.0.1:4871";

async function seedTasks(): Promise<Task[]> {
  const o = { source: "seed" as const, local_path: ROOT, seedDir };
  const app = createApp({
    port: 4871,
    repo: "a/b",
    source: "seed",
    hasCredential: () => false,
    webRoot: "/nonexistent",
    reader: createSeedSource(seedDir),
    line: {
      table: loadDispatchTable(ROOT),
      account: "seed-owner",
      dispatchRecords: () => readDispatchState(dispatchStatePath(o)),
      dispatchOutcomes: () => readDispatchOutcome(dispatchOutcomePath(o)),
      traces: () => ({ get: () => [] }),
    },
  });
  const res = await app.request("/api/tasks", { headers: { Host: HOST } });
  return ((await res.json()) as { tasks: Task[] }).tasks;
}

function containerStarts(tasks: Task[]): Map<number, string | null> {
  const m = new Map<number, string | null>();
  for (const t of tasks) {
    if (t.place?.state !== "running") continue;
    const r = readSeedContainers(seedDir, t.number);
    const starts = r.status === "ok" ? r.containers.filter((c) => c.state === "running").map((c) => c.started_at) : [];
    m.set(t.number, starts.find((s) => s !== null) ?? null);
  }
  return m;
}

describe("seed 涵蓋第 2 塊要錄的情境", () => {
  // 「表外」不在這裡：派工表（.factory/dispatch.py，共用零件）的每個標籤都歸得到站或停靠點，
  // 所以 seed 造不出 unknown_labels 非空的任務。見 PR 說明。
  it("多標與多PR的筆數都大於 0，各自點得到一筆任務", async () => {
    const tasks = await seedTasks();
    const now = readFileSync(join(seedDir, "now.txt"), "utf8").trim();
    const anomaly = computeCells(tasks, now, new Map()).find((c) => c.key === "anomaly")!;
    const text = anomaly.sub.map((p) => p.text).join(" ");
    for (const name of ["多標", "多PR"]) expect(text, name).toContain(name);
    expect(anomaly.sub.every((p) => p.href !== null)).toBe(true);
    expect(tasksInBox(tasks, "異常").length).toBeGreaterThan(0);
  });

  it("進行中兩種來源的句子各出現一次：有容器開始時間的一筆、沒有容器的一筆", async () => {
    const tasks = await seedTasks();
    const now = readFileSync(join(seedDir, "now.txt"), "utf8").trim();
    const starts = containerStarts(tasks);
    const running = tasks.filter((t) => t.place?.state === "running" && t.state === "open");
    const withContainer = running.filter((t) => starts.get(t.number) != null);
    const without = running.filter((t) => starts.get(t.number) == null);
    expect(withContainer.length).toBeGreaterThan(0);
    expect(without.length).toBeGreaterThan(0);
    // 單看一筆，才分得出是哪一種來源的句子。
    const one = (t: Task): string => computeCells([t], now, starts).find((c) => c.key === "running")!.sub[0]!.text;
    expect(one(withContainer[0]!)).toContain("（從容器開始算）");
    expect(one(without.find((t) => t.place?.since != null) ?? without[0]!)).toContain("（從貼標籤算，讀不到容器）");
  });

  it("異常任務的等級不同（至少兩種：含沒標等級的或不同等級）", async () => {
    const tasks = await seedTasks();
    const levels = new Set(tasksInBox(tasks, "異常").map((t) => t.severity.level));
    expect(levels.size).toBeGreaterThanOrEqual(2);
  });
});
