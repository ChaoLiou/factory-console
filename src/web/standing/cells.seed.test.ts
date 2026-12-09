import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { StandingRuns, Task } from "../../shared/model.ts";
import { createApp } from "../../server/app.ts";
import { loadDispatchTable } from "../../server/line/table.ts";
import { dispatchOutcomePath, readDispatchOutcome } from "../../server/local/dispatch-outcome.ts";
import { dispatchStatePath, readDispatchState } from "../../server/local/dispatch-state.ts";
import { standingDirs } from "../../server/main.ts";
import { createSeedSource } from "../../server/source/seed.ts";
import { tasksInBox } from "../map/PipelineMap.tsx";
import { computeCells } from "./cells.ts";

// 預覽要錄的情境，seed 都要有。筆數不寫死，只確認每一種都大於 0。
const ROOT = resolve(import.meta.dirname, "..", "..", "..");
const seedDir = join(ROOT, "seed");
const HOST = "127.0.0.1:4871";

// run log 檔名是本地時間；seed 的檔名照 UTC 寫。
const savedTz = process.env.TZ;
beforeEach(() => {
  process.env.TZ = "UTC";
});
afterEach(() => {
  if (savedTz === undefined) delete process.env.TZ;
  else process.env.TZ = savedTz;
});

async function seedData(): Promise<{ tasks: Task[]; runs: StandingRuns; now: string }> {
  const o = { source: "seed" as const, local_path: ROOT, seedDir };
  const app = createApp({
    port: 4871,
    repo: "a/b",
    source: "seed",
    hasCredential: () => false,
    webRoot: "/nonexistent",
    reader: createSeedSource(seedDir),
    standing: standingDirs({ source: "seed", local_path: ROOT }, ROOT),
    line: {
      table: loadDispatchTable(ROOT),
      account: "seed-owner",
      dispatchRecords: () => readDispatchState(dispatchStatePath(o)),
      dispatchOutcomes: () => readDispatchOutcome(dispatchOutcomePath(o)),
      traces: () => ({ get: () => [] }),
    },
  });
  const tasks = ((await (await app.request("/api/tasks", { headers: { Host: HOST } })).json()) as { tasks: Task[] }).tasks;
  const runs = (await (await app.request("/api/standing/runs", { headers: { Host: HOST } })).json()) as StandingRuns;
  const now = readFileSync(join(seedDir, "now.txt"), "utf8").trim();
  return { tasks, runs, now };
}

describe("seed 涵蓋第 2 塊要錄的情境", () => {
  // 「例外」不在這裡：派工表（.factory/dispatch.py，共用零件）的每個標籤都歸得到站或停靠點，
  // 所以 seed 造不出 unknown_labels 非空的任務。見 PR 說明。
  it("多狀態與多PR的筆數都大於 0，各自點得到一筆任務", async () => {
    const { tasks, runs, now } = await seedData();
    const anomaly = computeCells(tasks, now, runs).find((c) => c.key === "anomaly")!;
    const text = anomaly.sub.map((p) => p.text).join(" ");
    for (const name of ["多狀態", "多PR"]) expect(text, name).toContain(name);
    expect(anomaly.sub.every((p) => p.href !== null)).toBe(true);
    expect(tasksInBox(tasks, "異常").length).toBeGreaterThan(0);
  });

  it("進行中：筆數含沒有 log 的，副標是有 log 的那一筆的站內時間，而且是可點的連結", async () => {
    const { tasks, runs, now } = await seedData();
    const running = tasks.filter((t) => t.place?.state === "running" && t.state === "open");
    const withLog = running.filter((t) => runs.runs.some((r) => r.task === t.number && r.station === t.place!.box));
    expect(withLog.length).toBeGreaterThan(0);
    expect(withLog.length).toBeLessThan(running.length);
    const cell = computeCells(tasks, now, runs).find((c) => c.key === "running")!;
    expect(cell.title).toBe(`進行中 ${running.length} 筆`);
    expect(cell.sub).toHaveLength(1);
    expect(cell.sub[0]!.text).toMatch(/已進行 .+（站內/);
    expect(cell.sub[0]!.href).toMatch(/^#\/task\/\d+$/);
  });

  it("進行中全沒有 log：副標沒有字、筆數照算", async () => {
    const { tasks, now } = await seedData();
    const running = tasks.filter((t) => t.place?.state === "running" && t.state === "open");
    const cell = computeCells(tasks, now, { ok: true, runs: [], typical: {} }).find((c) => c.key === "running")!;
    expect(cell.title).toBe(`進行中 ${running.length} 筆`);
    expect(cell.sub).toEqual([]);
  });

  it("異常任務的等級不同（至少兩種：含沒標等級的或不同等級）", async () => {
    const { tasks } = await seedData();
    const levels = new Set(tasksInBox(tasks, "異常").map((t) => t.severity.level));
    expect(levels.size).toBeGreaterThanOrEqual(2);
  });
});
