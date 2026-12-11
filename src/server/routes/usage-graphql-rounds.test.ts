import { mkdtempSync, rmSync, writeFileSync, appendFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UsageResponse } from "../../shared/model.ts";
import { createQuotaOctokit, createQuotaTracker, type QuotaTracker } from "../source/quota.ts";
import { registerUsageRoutes, type UsageRouteOptions } from "./usage.ts";

// 數 node:fs 的 readSync、statSync 被叫幾次。其他照原樣。
const counts = vi.hoisted(() => ({ readSync: 0, statSync: 0 }));
vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return {
    ...actual,
    readSync: ((...a: Parameters<typeof actual.readSync>) => {
      counts.readSync++;
      return actual.readSync(...a);
    }) as typeof actual.readSync,
    statSync: ((...a: Parameters<typeof actual.statSync>) => {
      counts.statSync++;
      return (actual.statSync as (...x: unknown[]) => unknown)(...a);
    }) as typeof actual.statSync,
  };
});

const AT = "2026-12-11T12:00:00Z";
const NOW = "2026-12-11T12:01:00.000Z";
const RESET = Math.floor(Date.parse(AT) / 1000) + 3600;

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "usage-rounds-route-"));
  counts.readSync = 0;
  counts.statSync = 0;
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const roundsFile = () => join(dir, "dispatch-rounds.jsonl");
const line = (graphql: unknown) =>
  `${JSON.stringify({ at: AT, github: { graphql }, running: [1], started: [2], halt: "h" })}\n`;

function appOf(over: Partial<UsageRouteOptions> = {}, withRounds = true): Hono {
  const app = new Hono();
  registerUsageRoutes(app, {
    source: "github",
    now: () => NOW,
    dirs: {
      runningFile: join(dir, "dispatch-running.json"),
      outcomeFile: join(dir, "dispatch-outcome.json"),
      traceDir: join(dir, "traces"),
      ...(withRounds ? { roundsFile: roundsFile() } : {}),
    },
    ...over,
  });
  return app;
}

async function get(app: Hono): Promise<UsageResponse> {
  return (await (await app.request("/api/usage")).json()) as UsageResponse;
}

const GOOD = { remaining: 4900, limit: 5000, reset: RESET };
const restTracker = (over: Partial<QuotaTracker> = {}): QuotaTracker => ({
  observe: () => {},
  current: () => null,
  snapshot: () => ({
    rest: { state: "ok", remaining: 55, limit: 60, reset_at: "2026-12-11T13:00:00.000Z" },
    // 追蹤器的 GraphQL 不該被用。
    graphql: { state: "ok", remaining: 1, limit: 2, reset_at: "2026-12-11T13:00:00.000Z" },
  }),
  ...over,
});

describe("github 模式的額度：GraphQL 讀紀錄檔，REST 讀追蹤器", () => {
  it("GraphQL 來自紀錄，REST 來自追蹤器", async () => {
    writeFileSync(roundsFile(), line(GOOD));
    const body = await get(appOf({ tracker: restTracker() }));
    expect(body.quota.graphql).toEqual({
      state: "ok",
      remaining: 4900,
      limit: 5000,
      reset_at: new Date(RESET * 1000).toISOString(),
      as_of: "2026-12-11T12:00:00.000Z",
    });
    expect(body.quota.rest).toMatchObject({ state: "ok", remaining: 55 });
    expect(body.quota.rest).not.toHaveProperty("as_of");
  });
  it("紀錄檔壞掉：GraphQL failed，REST 照回", async () => {
    writeFileSync(roundsFile(), "{壞\n");
    const body = await get(appOf({ tracker: restTracker() }));
    expect(body.quota.graphql).toEqual({ state: "failed" });
    expect(body.quota.rest).toMatchObject({ state: "ok", remaining: 55 });
  });
  it("紀錄檔不存在：GraphQL none，REST 照回", async () => {
    const body = await get(appOf({ tracker: restTracker() }));
    expect(body.quota.graphql).toEqual({ state: "none" });
    expect(body.quota.rest).toMatchObject({ state: "ok" });
  });
  it("追蹤器丟錯：REST failed，GraphQL 照回", async () => {
    writeFileSync(roundsFile(), line(GOOD));
    const boom = restTracker({
      snapshot: () => {
        throw new Error("壞了");
      },
    });
    const body = await get(appOf({ tracker: boom }));
    expect(body.quota.rest).toEqual({ state: "failed" });
    expect(body.quota.graphql).toMatchObject({ state: "ok", remaining: 4900 });
  });
  it("沒給 roundsFile 或沒給追蹤器：各自 none", async () => {
    const a = await get(appOf({ tracker: restTracker() }, false));
    expect(a.quota.graphql).toEqual({ state: "none" });
    writeFileSync(roundsFile(), line(GOOD));
    const b = await get(appOf());
    expect(b.quota.rest).toEqual({ state: "none" });
    expect(b.quota.graphql).toMatchObject({ state: "ok" });
  });
  it("回應裡找不到路徑，也找不到 running、started、halt", async () => {
    writeFileSync(roundsFile(), line(GOOD));
    const text = JSON.stringify(await get(appOf({ tracker: restTracker() })));
    for (const w of [dir, "dispatch-rounds", "running\":[", "started", "halt"]) expect(text).not.toContain(w);
  });
  // 第 2 塊起 seed 模式給了 roundsFile 就走紀錄檔（見下面 seed 那一組）；沒給就仍讀 usage.json。
  it("seed 模式沒給 roundsFile：不讀紀錄檔", async () => {
    writeFileSync(roundsFile(), line(GOOD));
    const body = await get(appOf({ source: "seed" }, false));
    expect(body.quota.graphql).toEqual({ state: "none" });
  });
});

describe("請求預算", () => {
  it("60 秒、每 30 秒一次、檔案沒變：readSync ≤ 1、statSync ≤ N、octokit request = 0", async () => {
    writeFileSync(roundsFile(), line(GOOD));
    let requests = 0;
    const tracker = createQuotaTracker(() => Date.parse(NOW));
    // 追蹤器包著假的 octokit。路由不該讓它發出任何請求。
    createQuotaOctokit(
      {
        request: async () => {
          requests++;
          return { data: {}, headers: {} } as never;
        },
      },
      tracker,
    );
    const app = appOf({ tracker });
    const N = 3;
    for (let i = 0; i < N; i++) {
      const body = await get(app);
      expect(body.quota.graphql).toMatchObject({ state: "ok" });
    }
    // 其他三塊也會 stat，所以只看 readSync 與 octokit，statSync 的上限放寬到「紀錄那一支每次至多一次」要另外量。
    expect(counts.readSync).toBeLessThanOrEqual(1);
    expect(requests).toBe(0);
  });

  it("紀錄那一支的 statSync：每次路由呼叫至多一次", async () => {
    writeFileSync(roundsFile(), line(GOOD));
    // 只留紀錄那一塊：沒有其他檔案，其他塊的 stat 都是 ENOENT，仍會算一次，所以先量基準。
    const app = appOf();
    await get(app);
    counts.statSync = 0;
    counts.readSync = 0;
    const N = 4;
    for (let i = 0; i < N; i++) await get(app);
    const withFile = counts.statSync;
    expect(counts.readSync).toBe(0);

    const base = appOf({}, false);
    counts.statSync = 0;
    for (let i = 0; i < N; i++) await get(base);
    expect(withFile - counts.statSync).toBeLessThanOrEqual(N);
  });

  it("檔案變了才多讀一次", async () => {
    writeFileSync(roundsFile(), line(GOOD));
    const app = appOf();
    await get(app);
    await get(app);
    expect(counts.readSync).toBe(1);
    appendFileSync(roundsFile(), line({ remaining: 10, limit: 5000, reset: RESET }));
    const body = await get(app);
    expect(body.quota.graphql).toMatchObject({ remaining: 10 });
    expect(counts.readSync).toBe(2);
  });
});

describe("seed 模式的 GraphQL：走紀錄檔，三個情境", () => {
  const SEED_NOW = "2026-12-04T12:00:00.000Z";
  const seedDir = join(process.cwd(), "seed");
  const seedApp = (over: { rounds?: boolean } = {}): Hono => {
    const app = new Hono();
    registerUsageRoutes(app, {
      source: "seed",
      now: () => SEED_NOW,
      dirs: {
        runningFile: join(dir, "dispatch-running.json"),
        outcomeFile: join(dir, "dispatch-outcome.json"),
        traceDir: join(dir, "traces"),
        seedUsageFile: join(seedDir, "usage.json"),
        roundsFile: join(seedDir, "dispatch-rounds.jsonl"),
        ...(over.rounds === false ? {} : { roundsStaleFile: join(seedDir, "dispatch-rounds-stale.jsonl") }),
      },
    });
    return app;
  };
  const seedGet = async (q: string, app = seedApp()): Promise<UsageResponse> =>
    (await (await app.request(`/api/usage${q}`)).json()) as UsageResponse;

  it("不加參數：GraphQL 是 ok，as_of 是 now 前 2 分鐘，沒有 stale", async () => {
    const g = (await seedGet("")).quota.graphql;
    expect(g).toMatchObject({ state: "ok", as_of: "2026-12-04T11:58:00.000Z" });
    expect(g).not.toHaveProperty("stale");
  });

  it("graphql-stale：ok 而且 stale: true，as_of 是 45 分鐘前", async () => {
    const g = (await seedGet("?seed-usage=graphql-stale")).quota.graphql;
    expect(g).toMatchObject({ state: "ok", stale: true, as_of: "2026-12-04T11:15:00.000Z" });
  });

  it("graphql-no-file：none", async () => {
    expect((await seedGet("?seed-usage=graphql-no-file")).quota.graphql).toEqual({ state: "none" });
  });

  it("graphql-unreadable：failed", async () => {
    expect((await seedGet("?seed-usage=graphql-unreadable")).quota.graphql).toEqual({ state: "failed" });
  });

  it("三個情境 REST 都照常", async () => {
    const plain = (await seedGet("")).quota.rest;
    expect(plain.state).toBe("ok");
    for (const v of ["graphql-stale", "graphql-no-file", "graphql-unreadable"]) {
      expect((await seedGet(`?seed-usage=${v}`)).quota.rest).toEqual(plain);
    }
  });

  it("github 模式忽略這三個值", async () => {
    writeFileSync(roundsFile(), line(GOOD));
    const app = appOf();
    const plain = await get(app);
    for (const v of ["graphql-stale", "graphql-no-file", "graphql-unreadable"]) {
      const res = (await (await app.request(`/api/usage?seed-usage=${v}`)).json()) as UsageResponse;
      expect(res.quota.graphql).toEqual(plain.quota.graphql);
    }
  });
});
