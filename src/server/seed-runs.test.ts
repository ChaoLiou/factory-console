import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { HIGH_FACTOR } from "../shared/trace-rules.ts";
import type { StandingRuns, Task } from "../shared/model.ts";
import { createApp } from "./app.ts";
import { loadDispatchTable } from "./line/table.ts";
import { dispatchOutcomePath, readDispatchOutcome } from "./local/dispatch-outcome.ts";
import { dispatchStatePath, readDispatchState } from "./local/dispatch-state.ts";
import { readRuns } from "./local/runs.ts";
import { standingDirs } from "./main.ts";
import { createSeedSource } from "./source/seed.ts";

// 預覽（seed 模式）要錄的站內時間情境，seed/dispatch-running.json 與 seed/traces/ 都要有。
// 筆數與時間從 seed 讀，不寫死：只確認四種情況各至少一筆。
const ROOT = resolve(import.meta.dirname, "..", "..");
const seedDir = join(ROOT, "seed");
const HOST = { Host: "127.0.0.1:4872" };

async function load(): Promise<{ tasks: Task[]; standing: StandingRuns; now: number }> {
  const o = { source: "seed" as const, local_path: ROOT, seedDir };
  const app = createApp({
    port: 4872,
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
      runningTasks: () => new Set(readRuns(standingDirs({ source: "seed", local_path: ROOT }, ROOT).runningFile).runs.map((r) => r.task)),
    },
  });
  const tasks = ((await (await app.request("/api/tasks", { headers: HOST })).json()) as { tasks: Task[] }).tasks;
  const standing = (await (await app.request("/api/standing/runs", { headers: HOST })).json()) as StandingRuns;
  const now = Date.parse(readFileSync(join(seedDir, "now.txt"), "utf8").trim());
  return { tasks, standing, now };
}

describe("seed 的站內時間情境", () => {
  it("路由讀得到 seed/dispatch-running.json，而且有各站平常", async () => {
    const { standing } = await load();
    expect(standing.ok).toBe(true);
    expect(standing.runs.length).toBeGreaterThan(0);
    expect(Object.keys(standing.typical).length).toBeGreaterThan(0);
  });

  // 進行中只看 dispatch-running.json（status-fix #502），所以不會再有「沒有 log」的進行中任務。
  it("進行中的任務同時有三種：log 早於 place.since、有 log 且正常、有 log 且超過平常的 HIGH_FACTOR 倍", async () => {
    const { tasks, standing, now } = await load();
    const running = tasks.filter((t) => t.state === "open" && t.place?.state === "running");
    const kinds = new Set<string>();
    for (const t of running) {
      const box = t.place!.box as keyof StandingRuns["typical"];
      const run = standing.runs.find((r) => r.task === t.number && r.station === box);
      if (run === undefined) {
        kinds.add("沒有 log");
        continue;
      }
      const since = t.place!.since;
      if (since !== null && Date.parse(run.started_at) < Date.parse(since)) {
        kinds.add("早於 since");
        continue;
      }
      const typical = standing.typical[box];
      if (typical === undefined) continue;
      kinds.add(now - Date.parse(run.started_at) >= typical * HIGH_FACTOR ? "超過平常" : "正常");
    }
    expect([...kinds].sort()).toEqual(["正常", "早於 since", "超過平常"].sort());
  });

  it("派工沒記的任務不出現在結果裡", async () => {
    const { standing } = await load();
    expect(standing.runs.filter((r) => r.task === 102)).toEqual([]);
  });

  it("seed/dispatch-running.json 沒有 /home/，而且不再有 seed/runs/", () => {
    expect(readFileSync(join(seedDir, "dispatch-running.json"), "utf8")).not.toContain("/home/");
    expect(existsSync(join(seedDir, "runs"))).toBe(false);
  });
});
