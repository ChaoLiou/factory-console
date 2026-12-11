import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { RelationsResponse, Task } from "../shared/model.ts";
import { type Blocker, waitingOn } from "../shared/waiting-on.ts";
import { createApp } from "./app.ts";
import { createLineContext } from "./main.ts";
import { createSeedSource } from "./source/seed.ts";

// 預覽初始資料（CONSOLE_SOURCE=seed）要涵蓋「在等 #N」的每個擋住者的各種狀態。
// 與畫面用同一份判斷：任務清單與關係走 API，再交給 waitingOn。
const ROOT = resolve(import.meta.dirname, "..", "..");
const PORT = 4872;
const HOST = `127.0.0.1:${PORT}`;

async function blockersBySeed(): Promise<Map<number, Blocker[]>> {
  const app = createApp({
    port: PORT,
    repo: "a/b",
    source: "seed",
    hasCredential: () => false,
    webRoot: "/nonexistent",
    reader: createSeedSource(join(ROOT, "seed")),
    line: createLineContext({ source: "seed", local_path: ROOT }, ROOT),
  });
  const get = (path: string) => app.request(path, { headers: { Host: HOST } });
  const { tasks } = (await (await get("/api/tasks")).json()) as { tasks: Task[] };
  const rel = (await (await get("/api/relations")).json()) as RelationsResponse;
  const input = { phase: "loaded" as const, status: rel.status, relations: rel.relations };
  const out = new Map<number, Blocker[]>();
  for (const t of tasks) {
    const view = waitingOn(t, input, tasks);
    if (view.kind === "waiting") out.set(t.number, view.blockers);
  }
  return out;
}

describe("seed 的擋住者狀態", () => {
  it("五種 Blocker.state 各至少一筆", async () => {
    const all = [...(await blockersBySeed()).values()].flat();
    const seen = new Set(all.map((b) => b.state));
    for (const s of ["running", "waiting", "queued", "holding", "unlinked"] as const) {
      expect(seen.has(s), `缺 ${s}`).toBe(true);
    }
  });

  it("有一張卡的擋住者多於 3 個", async () => {
    const by = await blockersBySeed();
    expect([...by.values()].some((b) => b.length > 3)).toBe(true);
  });

  it("holding 的擋住者帶它在等的編號", async () => {
    const all = [...(await blockersBySeed()).values()].flat();
    const holding = all.filter((b) => b.state === "holding");
    expect(holding.length).toBeGreaterThan(0);
    for (const b of holding) expect(b.waitingFor.length).toBeGreaterThan(0);
  });
});
