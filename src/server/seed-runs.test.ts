import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { HIGH_FACTOR } from "../shared/trace-rules.ts";
import type { StandingRuns, Task } from "../shared/model.ts";
import { createApp } from "./app.ts";
import { loadDispatchTable } from "./line/table.ts";
import { dispatchOutcomePath, readDispatchOutcome } from "./local/dispatch-outcome.ts";
import { dispatchStatePath, readDispatchState } from "./local/dispatch-state.ts";
import { standingDirs } from "./main.ts";
import { createSeedSource } from "./source/seed.ts";

// 預覽（seed 模式）要錄的站內時間情境，seed/runs/ 與 seed/traces/ 都要有。
// 筆數與時間從 seed 讀，不寫死：只確認四種情況各至少一筆。
const ROOT = resolve(import.meta.dirname, "..", "..");
const seedDir = join(ROOT, "seed");
const HOST = { Host: "127.0.0.1:4872" };

const savedTz = process.env.TZ;
beforeEach(() => {
  // run log 檔名是本地時間；seed 的檔名照 UTC 寫。
  process.env.TZ = "UTC";
});
afterEach(() => {
  if (savedTz === undefined) delete process.env.TZ;
  else process.env.TZ = savedTz;
});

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
    },
  });
  const tasks = ((await (await app.request("/api/tasks", { headers: HOST })).json()) as { tasks: Task[] }).tasks;
  const standing = (await (await app.request("/api/standing/runs", { headers: HOST })).json()) as StandingRuns;
  const now = Date.parse(readFileSync(join(seedDir, "now.txt"), "utf8").trim());
  return { tasks, standing, now };
}

describe("seed 的站內時間情境", () => {
  it("路由讀得到 seed/runs/，而且有各站平常", async () => {
    const { standing } = await load();
    expect(standing.ok).toBe(true);
    expect(standing.runs.length).toBeGreaterThan(0);
    expect(Object.keys(standing.typical).length).toBeGreaterThan(0);
  });

  it("進行中的任務同時有四種：沒有 log、log 早於 place.since、有 log 且正常、有 log 且超過平常的 HIGH_FACTOR 倍", async () => {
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
    expect([...kinds].sort()).toEqual(["正常", "早於 since", "沒有 log", "超過平常"].sort());
  });

  it("壞檔名、空檔、.recovered.txt 不出現在結果裡", async () => {
    const { standing } = await load();
    // 任務 102 的三個檔（空檔、.recovered.txt、13 月）都不算，所以它沒有 log。
    expect(standing.runs.filter((r) => r.task === 102)).toEqual([]);
  });

  it("seed/runs/ 的每個檔都沒有 /home/，大小對得上情境（有一個空檔）", () => {
    const names = readdirSync(join(seedDir, "runs"));
    expect(names.some((n) => statSync(join(seedDir, "runs", n)).size === 0)).toBe(true);
    expect(names.some((n) => n.endsWith(".recovered.txt"))).toBe(true);
    for (const n of names) expect(readFileSync(join(seedDir, "runs", n), "utf8")).not.toContain("/home/");
  });
});
