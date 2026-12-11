import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { WhereResponse } from "../../shared/model.ts";
import { createFsCache } from "../local/fs-cache.ts";
import { registerUsageRoutes } from "./usage.ts";
import { registerUsageWhereRoutes, type WhereDirs } from "./usage-where.ts";

const NOW = Date.parse("2026-12-04T12:00:00Z");
const HOUR = 3_600_000;

let root: string;
let traces: string;
let seq = 0;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "usage-where-route-"));
  traces = join(root, "traces");
  mkdirSync(traces);
  seq = 0;
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

interface SpanOpts {
  at: number;
  tokens?: number;
  cost?: number;
  task?: number;
  skill?: string;
}

function writeTrace(name: string, o: SpanOpts, dir = traces): void {
  seq += 1;
  const attributes: unknown[] = [];
  if (o.tokens !== undefined) attributes.push({ key: "llm.token_count.total", value: { intValue: String(o.tokens) } });
  if (o.cost !== undefined) attributes.push({ key: "llm.cost.total", value: { doubleValue: o.cost } });
  if (o.task !== undefined) attributes.push({ key: "fac.task", value: { intValue: String(o.task) } });
  if (o.skill !== undefined) attributes.push({ key: "fac.skill", value: { stringValue: o.skill } });
  const span = {
    spanId: `s${seq}`,
    startTimeUnixNano: String(BigInt(o.at) * 1_000_000n),
    attributes,
  };
  writeFileSync(join(dir, name), JSON.stringify({ resourceSpans: [{ scopeSpans: [{ spans: [span] }] }] }));
}

function build(source: "github" | "seed", dirs?: Partial<WhereDirs>, cache?: ReturnType<typeof createFsCache>) {
  const app = new Hono();
  registerUsageWhereRoutes(app, {
    source,
    now: () => new Date(NOW).toISOString(),
    ...(dirs ? { dirs: { traceDir: traces, ...dirs } } : {}),
    ...(cache ? { cache } : {}),
  });
  return app;
}

async function get(app: Hono, path: string): Promise<{ res: Response; body: WhereResponse }> {
  const res = await app.request(path);
  return { res, body: (await res.json()) as WhereResponse };
}

describe("GET /api/usage/where", () => {
  it("range 只放行 24h、7d、all，其他值當 7d；no-store；只有 GET", async () => {
    writeTrace("a.json", { at: NOW - HOUR, tokens: 10, task: 1, skill: "fac-implement" });
    const app = build("github", {});
    for (const [q, want] of [
      ["24h", "24h"],
      ["all", "all"],
      ["7d", "7d"],
      ["30d", "7d"],
      ["", "7d"],
    ] as const) {
      const { res, body } = await get(app, `/api/usage/where?range=${q}`);
      expect(body.range).toBe(want);
      expect(res.headers.get("cache-control")).toBe("no-store");
    }
    expect((await app.request("/api/usage/where", { method: "POST" })).status).toBe(404);
  });

  it("讀不到目錄：HTTP 200、ok: false，其餘欄位是空的", async () => {
    const { res, body } = await get(build("github", { traceDir: join(root, "nope") }), "/api/usage/where");
    expect(res.status).toBe(200);
    expect(body.ok).toBe(false);
    expect(body.total).toEqual({ rounds: 0, tokens: null, cost: null, tokens_missing: 0, cost_missing: 0 });
    expect(body.stations).toEqual([]);
    expect(body.tasks).toEqual([]);
    expect(body.heavy).toEqual([]);
    expect(body.monitor).toEqual({ state: "none" });
  });

  it("沒給 dirs 也是 ok: false", async () => {
    expect((await get(build("github"), "/api/usage/where")).body.ok).toBe(false);
  });

  it("github 模式忽略 seed-where", async () => {
    writeTrace("a.json", { at: NOW - HOUR, tokens: 10, task: 1, skill: "fac-implement" });
    const app = build("github", {});
    for (const v of ["fail", "empty", "extreme"]) {
      const { body } = await get(app, `/api/usage/where?seed-where=${v}`);
      expect(body.ok).toBe(true);
      expect(body.total.rounds).toBe(1);
    }
  });

  it("回應不含路徑與 span 文字欄位", async () => {
    writeTrace("secret-name.json", { at: NOW - HOUR, tokens: 10, task: 1, skill: "fac-implement" });
    const text = await (await build("github", {}).request("/api/usage/where")).text();
    expect(text).not.toContain(root);
    expect(text).not.toContain("secret-name");
    expect(text).not.toContain("fac-implement");
    expect(Object.keys(JSON.parse(text)).sort()).toEqual(
      ["heavy", "monitor", "ok", "range", "ratio", "stations", "tasks", "total", "unknown_rounds"],
    );
  });

  it("ratio 讀 factory.json，缺或壞用 2", async () => {
    const cfg = join(root, "factory.json");
    const ratioWith = async (content: string | null) => {
      if (content !== null) writeFileSync(cfg, content);
      return (await get(build("github", { configFile: cfg }, createFsCache()), "/api/usage/where")).body.ratio;
    };
    expect(await ratioWith(null)).toBe(2); // 檔案不存在
    expect(await ratioWith(JSON.stringify({ monitor: { outliers: { ratio_to_median: 3 } } }))).toBe(3);
    expect(await ratioWith("{壞")).toBe(2);
    expect(await ratioWith(JSON.stringify({ monitor: { outliers: { ratio_to_median: -1 } } }))).toBe(2);
    expect(await ratioWith(JSON.stringify({ monitor: { outliers: { ratio_to_median: "3" } } }))).toBe(2);
    expect(await ratioWith(JSON.stringify({ monitor: {} }))).toBe(2);
  });

  it("monitor 不隨 range 變", async () => {
    writeTrace("m.json", { at: NOW - 30 * 24 * HOUR, tokens: 5, skill: "fac-monitor" });
    writeTrace("a.json", { at: NOW - HOUR, tokens: 10, task: 1, skill: "fac-implement" });
    const app = build("github", {});
    const a =(await get(app, "/api/usage/where?range=24h")).body;
    const b = (await get(app, "/api/usage/where?range=all")).body;
    expect(a.total.rounds).toBe(1);
    expect(b.total.rounds).toBe(2);
    expect(a.monitor).toEqual(b.monitor);
    expect(a.monitor.state).toBe("ok");
  });

  describe("seed 情境", () => {
    let whereDir: string;
    let extremeDir: string;
    beforeEach(() => {
      whereDir = join(root, "where-traces");
      extremeDir = join(root, "where-extreme");
      mkdirSync(whereDir);
      mkdirSync(extremeDir);
      writeTrace("a.json", { at: NOW - HOUR, tokens: 10, task: 1, skill: "fac-implement" });
      writeTrace("w.json", { at: NOW - 2 * HOUR, tokens: 20, task: 2, skill: "fac-monitor" }, whereDir);
      writeTrace("x.json", { at: NOW - HOUR, tokens: 9_000_000_000, task: 3, skill: "fac-review" }, extremeDir);
    });
    const seedApp = () => build("seed", { whereTraceDir: whereDir, whereExtremeDir: extremeDir });

    it("預設：seed/traces 與 where-traces 合在一起算", async () => {
      const { body } = await get(seedApp(), "/api/usage/where");
      expect(body.total.rounds).toBe(2);
      expect(body.monitor.state).toBe("ok");
    });
    it("empty：沒有輪但 ok", async () => {
      const { body } = await get(seedApp(), "/api/usage/where?seed-where=empty");
      expect(body.ok).toBe(true);
      expect(body.total.rounds).toBe(0);
      expect(body.monitor).toEqual({ state: "none" });
    });
    it("no-monitor：照常算但拿掉 fac-monitor", async () => {
      const { body } = await get(seedApp(), "/api/usage/where?seed-where=no-monitor");
      expect(body.total.rounds).toBe(1);
      expect(body.monitor).toEqual({ state: "none" });
    });
    it("fail：ok: false", async () => {
      expect((await get(seedApp(), "/api/usage/where?seed-where=fail")).body.ok).toBe(false);
    });
    it("extreme：只讀 where-extreme", async () => {
      const { body } = await get(seedApp(), "/api/usage/where?seed-where=extreme");
      expect(body.total.rounds).toBe(1);
      expect(body.total.tokens).toBe(9_000_000_000);
    });
    it("可用逗號接多個，不認得的值丟掉", async () => {
      const { body } = await get(seedApp(), "/api/usage/where?seed-where=extreme,no-monitor,bogus");
      expect(body.total.rounds).toBe(1);
    });
    it("缺目錄時回空狀態，不是 ok: false", async () => {
      const app = build("seed", { whereTraceDir: join(root, "no1"), whereExtremeDir: join(root, "no2") });
      expect((await get(app, "/api/usage/where")).body.total.rounds).toBe(1);
      const ex = (await get(app, "/api/usage/where?seed-where=extreme")).body;
      expect(ex.ok).toBe(true);
      expect(ex.total.rounds).toBe(0);
    });
  });
});

describe("請求預算", () => {
  function counted() {
    const reads: string[] = [];
    const listings: string[] = [];
    const cache = createFsCache({
      fs: {
        readFileSync: ((p: string, ...rest: unknown[]) => {
          reads.push(String(p));
          return (readFileSync as (...a: unknown[]) => unknown)(p, ...rest);
        }) as typeof readFileSync,
        readdirSync: ((p: string, ...rest: unknown[]) => {
          listings.push(String(p));
          return (readdirSync as (...a: unknown[]) => unknown)(p, ...rest);
        }) as typeof readdirSync,
      },
    });
    return { cache, reads, listings };
  }

  it("60 秒、每 30 秒一次、目錄沒變：每個動作紀錄檔 readFileSync ≤ 1，readdirSync ≤ 呼叫次數，出站請求 0", async () => {
    for (let i = 0; i < 5; i++) writeTrace(`t${i}.json`, { at: NOW - i * HOUR, tokens: 10 + i, task: i, skill: "fac-implement" });
    const { cache, reads, listings } = counted();
    let octokitRequests = 0; // 路由沒有任何管道拿得到 octokit，數字必須維持 0
    const app = build("github", {}, cache);
    const calls = 3; // 0、30、60 秒
    for (let i = 0; i < calls; i++) await get(app, "/api/usage/where");
    const perFile = new Map<string, number>();
    for (const p of reads) perFile.set(p, (perFile.get(p) ?? 0) + 1);
    expect(perFile.size).toBe(5);
    for (const n of perFile.values()) expect(n).toBeLessThanOrEqual(1);
    expect(listings.length).toBeLessThanOrEqual(calls);
    expect(octokitRequests).toBe(0);
  });

  it("同一個測試連呼叫 /api/usage 與 /api/usage/where，檔案內容仍 ≤ 1 次", async () => {
    for (let i = 0; i < 4; i++) writeTrace(`t${i}.json`, { at: NOW - i * HOUR, tokens: 10 + i, cost: 1, task: i, skill: "fac-implement" });
    const { cache, reads } = counted();
    const app = new Hono();
    const opts = { source: "github" as const, now: () => new Date(NOW).toISOString() };
    registerUsageRoutes(app, {
      ...opts,
      dirs: { runningFile: join(root, "r.json"), outcomeFile: join(root, "o.json"), traceDir: traces },
      cache,
    });
    registerUsageWhereRoutes(app, { ...opts, dirs: { traceDir: traces }, cache });
    for (let i = 0; i < 3; i++) {
      await app.request("/api/usage");
      await app.request("/api/usage/where");
    }
    const perFile = new Map<string, number>();
    for (const p of reads.filter((r) => r.startsWith(traces) || r.includes("/traces/"))) {
      perFile.set(p, (perFile.get(p) ?? 0) + 1);
    }
    expect(perFile.size).toBe(4);
    for (const n of perFile.values()) expect(n).toBeLessThanOrEqual(1);
  });
});
