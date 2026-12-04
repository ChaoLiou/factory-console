import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { Console, Task } from "../shared/model.ts";
import { createApp } from "./app.ts";
import { loadDispatchTable } from "./line/table.ts";
import { dispatchOutcomePath, readDispatchOutcome } from "./local/dispatch-outcome.ts";
import { dispatchStatePath, readDispatchState } from "./local/dispatch-state.ts";
import { readSeedNow } from "./local/now.ts";
import { createSeedSource } from "./source/seed.ts";

const ROOT = resolve(import.meta.dirname, "..", "..");
const PORT = 4870;
const HOST = `127.0.0.1:${PORT}`;
const seedDir = join(ROOT, "seed");

function make(now?: () => string) {
  const o = { source: "seed" as const, local_path: ROOT, seedDir };
  return createApp({
    port: PORT,
    repo: "a/b",
    source: "seed",
    hasCredential: () => false,
    webRoot: "/nonexistent",
    ...(now ? { now } : {}),
    reader: createSeedSource(seedDir),
    line: {
      table: loadDispatchTable(ROOT),
      account: "seed-owner",
      dispatchRecords: () => readDispatchState(dispatchStatePath(o)),
      dispatchOutcomes: () => readDispatchOutcome(dispatchOutcomePath(o)),
      traces: () => ({ get: () => [] }),
    },
  });
}
const get = (app: ReturnType<typeof make>, path: string) => app.request(path, { headers: { Host: HOST } });

describe("GET /api/console 的 now", () => {
  it("seed 模式等於 seed/now.txt 那一行", async () => {
    const line = readFileSync(join(seedDir, "now.txt"), "utf8").trim();
    const res = await get(make(() => readSeedNow(seedDir)), "/api/console");
    expect(((await res.json()) as Console).now).toBe(line);
  });

  it("沒有注入時是處理請求的時間", async () => {
    const before = Date.now();
    const { now } = (await (await get(make(), "/api/console")).json()) as Console;
    expect(Date.parse(now)).toBeGreaterThanOrEqual(before - 1000);
    expect(Date.parse(now)).toBeLessThanOrEqual(Date.now() + 1000);
  });
});

describe("GET /api/tasks 的 place", () => {
  it("每一筆開著的任務都有 place，關掉的是 null", async () => {
    const { tasks } = (await (await get(make(), "/api/tasks")).json()) as { tasks: Task[] };
    expect(tasks.length).toBeGreaterThan(0);
    for (const t of tasks) {
      if (t.state === "open") expect(t.place, `#${t.number}`).not.toBeNull();
      else expect(t.place, `#${t.number}`).toBeNull();
    }
  });

  it("seed 裡派過而沒有結果的那筆是 running", async () => {
    const { tasks } = (await (await get(make(), "/api/tasks")).json()) as { tasks: Task[] };
    const t = tasks.find((x) => x.number === 102) as Task;
    expect(t.place).toMatchObject({ box: "實作", state: "running" });
  });
});
