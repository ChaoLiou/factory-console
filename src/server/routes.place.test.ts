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

  // Requirement 11：seed 要涵蓋的情況。seed-verify 用簡化的推導檢查同一件事，這裡拿真的路由對一次。
  it("seed 涵蓋三排、「＋N 筆」、跑中、排隊、兩種等多久與五種等廠主", async () => {
    const res = await get(make(() => readSeedNow(seedDir)), "/api/tasks");
    const { tasks } = (await res.json()) as { tasks: Task[] };
    const now = Date.parse(readFileSync(join(seedDir, "now.txt"), "utf8").trim());
    const places = tasks.flatMap((t) => (t.place ? [t.place] : []));
    const inBoxes = (boxes: string[]) => places.some((p) => boxes.includes(p.box));
    expect(inBoxes(["規格關卡", "審查關卡", "驗證關卡", "畫面分支"])).toBe(true);
    expect(inBoxes(["入口", "分辨", "規格", "實作", "審查", "驗證", "上線", "監控"])).toBe(true);
    expect(inBoxes(["補資訊", "待決定", "不做"])).toBe(true);
    expect(places.filter((p) => p.box === "實作").length).toBeGreaterThanOrEqual(7);
    expect(places.some((p) => p.state === "running")).toBe(true);
    expect(places.some((p) => p.state === "queued" && p.box !== "異常")).toBe(true);
    const waiting = places.filter((p) => p.state === "waiting");
    const age = (p: { since: string | null }) => (p.since === null ? null : now - Date.parse(p.since));
    const HOUR = 3600 * 1000;
    expect(waiting.some((p) => (age(p) ?? 0) > 24 * HOUR)).toBe(true);
    expect(waiting.some((p) => (age(p) ?? 0) > 4 * HOUR && (age(p) ?? 0) <= 24 * HOUR)).toBe(true);
    for (const box of ["規格關卡", "審查關卡", "驗證關卡", "補資訊", "畫面分支"]) {
      expect(waiting.some((p) => p.box === box), box).toBe(true);
    }
  });
});
