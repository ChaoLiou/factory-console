import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { Task } from "../../shared/model.ts";
import { createApp } from "../app.ts";
import type { EventContext } from "../events/context.ts";
import { loadDispatchTable } from "../line/table.ts";
import { createSeedSource } from "../source/seed.ts";
import type { CacheControl, ReadSource } from "../source/types.ts";
import { SEED_CACHE_AT } from "./read.ts";

const ROOT = resolve(import.meta.dirname, "..", "..", "..");
const PORT = 4870;
const HOST = `127.0.0.1:${PORT}`;
const seedDir = join(ROOT, "seed");
const table = loadDispatchTable(ROOT);

function line(cachedAt?: (n: number) => string | undefined) {
  return {
    table,
    account: "seed-owner",
    dispatchRecords: () => ({}),
    traces: () => ({ get: () => [] }),
    ...(cachedAt ? { cachedAt } : {}),
  };
}

function make(over: { source?: "seed" | "github"; cache?: CacheControl; cachedAt?: (n: number) => string | undefined; events?: EventContext } = {}) {
  const reader: ReadSource = createSeedSource(seedDir);
  return createApp({
    port: PORT,
    repo: "a/b",
    source: over.source ?? "seed",
    hasCredential: () => true,
    webRoot: "/nonexistent",
    reader,
    line: line(over.cachedAt),
    ...(over.cache ? { cache: over.cache } : {}),
    ...(over.events ? { events: over.events } : {}),
  });
}
const post = (app: ReturnType<typeof make>, path: string) => app.request(path, { method: "POST", headers: { Host: HOST, Origin: `http://${HOST}`, "Content-Type": "application/json" } });
const get = (app: ReturnType<typeof make>, path: string) => app.request(path, { headers: { Host: HOST } });

const seeded = (JSON.parse(readFileSync(join(seedDir, "issues.json"), "utf8")) as { issues: { number: number }[] }).issues;
const N = seeded[0]!.number;
const M = seeded[1]!.number;

describe("POST /api/tasks/:number/refresh", () => {
  it("存在的任務回 204，呼叫 refreshTask，且沒有碰 events 的寫入", async () => {
    const refreshed: number[] = [];
    let writes = 0;
    const events = new Proxy({}, { get: () => () => void writes++ }) as unknown as EventContext;
    const cache: CacheControl = { refreshTask: (n) => void refreshed.push(n), cachedAt: () => undefined };
    const res = await post(make({ cache, events }), `/api/tasks/${N}/refresh`);
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    expect(refreshed).toEqual([N]);
    expect(writes).toBe(0);
  });

  it("不存在的編號回 404 找不到，不呼叫 refreshTask", async () => {
    const refreshed: number[] = [];
    const cache: CacheControl = { refreshTask: (n) => void refreshed.push(n), cachedAt: () => undefined };
    const res = await post(make({ cache }), "/api/tasks/999999/refresh");
    expect(res.status).toBe(404);
    expect(await res.text()).toBe("找不到");
    expect(refreshed).toEqual([]);
  });

  it("seed 模式沒有快取：回 204，什麼都不做", async () => {
    expect((await post(make(), `/api/tasks/${N}/refresh`)).status).toBe(204);
  });

  it("沒有接受兩個以上編號的 refresh 路由", async () => {
    const app = make();
    for (const p of ["/api/tasks/refresh", `/api/tasks/${N},${M}/refresh`, `/api/tasks/${N}/${M}/refresh`]) {
      expect((await post(app, p)).status).not.toBe(204);
    }
    const src = readFileSync(join(import.meta.dirname, "refresh.ts"), "utf8");
    expect(src.match(/app\.(post|put|patch|delete|all)\(/g)).toHaveLength(1);
    expect(src).not.toMatch(/\/api\/tasks\/refresh|\/api\/refresh/);
  });
});

describe("cached_at", () => {
  it("命中快取時 GET /api/tasks/:number 有 cached_at；讀線上時沒有這個鍵", async () => {
    const hit = await (await get(make({ cachedAt: () => "2026-01-01T00:00:00.000Z" }), `/api/tasks/${N}`)).json();
    expect((hit as Task).cached_at).toBe("2026-01-01T00:00:00.000Z");
    const live = await (await get(make({ cachedAt: () => undefined }), `/api/tasks/${N}`)).json();
    expect("cached_at" in (live as object)).toBe(false);
  });

  it("seed 模式帶 ?seed-cache=<編號>：那一筆有 cached_at、其他筆沒有", async () => {
    const { tasks } = (await (await get(make(), `/api/tasks?seed-cache=${N}`)).json()) as { tasks: Task[] };
    expect(tasks.find((t) => t.number === N)!.cached_at).toBe(SEED_CACHE_AT);
    expect(tasks.filter((t) => t.number !== N).every((t) => !("cached_at" in t))).toBe(true);
    const one = (await (await get(make(), `/api/tasks/${N}?seed-cache=${N}`)).json()) as Task;
    expect(one.cached_at).toBe(SEED_CACHE_AT);
    const other = (await (await get(make(), `/api/tasks/${M}?seed-cache=${N}`)).json()) as Task;
    expect("cached_at" in other).toBe(false);
  });

  it("github 模式帶同一個參數時沒有", async () => {
    const { tasks } = (await (await get(make({ source: "github" }), `/api/tasks?seed-cache=${N}`)).json()) as { tasks: Task[] };
    expect(tasks.every((t) => !("cached_at" in t))).toBe(true);
  });

  it("contract.json 登記一條 from 是 specs/github-read-cache/，how 與 seed-cache 同一組寫法", () => {
    const contract = JSON.parse(readFileSync(join(ROOT, ".factory", "contract.json"), "utf8")) as {
      preview: { scenarios: { name: string; how: string; from: string }[] };
    };
    const mine = contract.preview.scenarios.filter((s) => s.from === "specs/github-read-cache/");
    expect(mine).toHaveLength(1);
    expect(mine[0]!.name).not.toBe("");
    expect(mine[0]!.how).toMatch(/\?seed-cache=<任務編號>/);
  });
});
