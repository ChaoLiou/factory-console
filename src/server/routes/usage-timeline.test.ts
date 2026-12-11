import {
  appendFileSync,
  closeSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { TimelineResponse } from "../../shared/model.ts";
import { createConfigChangeReader } from "../local/factory-changes.ts";
import { createFsCache } from "../local/fs-cache.ts";
import { createDispatchReader } from "../local/timeline-rounds.ts";
import { registerUsageRoutes } from "./usage.ts";
import { registerUsageWhereRoutes } from "./usage-where.ts";
import { registerUsageTimelineRoutes, type TimelineDirs, type UsageTimelineRouteOptions } from "./usage-timeline.ts";

const NOW = Date.parse("2026-12-04T12:00:00Z");
const HOUR = 3_600_000;
const MIN = 60_000;

let root: string;
let traces: string;
let seq = 0;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "usage-timeline-route-"));
  traces = join(root, "traces");
  mkdirSync(traces);
  seq = 0;
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function writeTrace(name: string, at: number, tokens = 100, dir = traces): void {
  seq += 1;
  const span = {
    spanId: `s${seq}`,
    startTimeUnixNano: String(BigInt(at) * 1_000_000n),
    endTimeUnixNano: String(BigInt(at + MIN) * 1_000_000n),
    attributes: [
      { key: "llm.token_count.total", value: { intValue: String(tokens) } },
      { key: "fac.task", value: { intValue: "1" } },
      { key: "fac.skill", value: { stringValue: "fac-implement" } },
    ],
  };
  writeFileSync(join(dir, name), JSON.stringify({ resourceSpans: [{ scopeSpans: [{ spans: [span] }] }] }));
}

function rowLine(at: number, extra: Record<string, unknown> = {}): string {
  return (
    JSON.stringify({
      at: new Date(at).toISOString(),
      running: [1],
      github: { graphql: { limit: 5000, remaining: 4000 } },
      machine: { cpu: { busy: 0.5 }, memory: { used: 4, total: 8 } },
      ...extra,
    }) + "\n"
  );
}

function build(source: "github" | "seed", dirs?: Partial<TimelineDirs>, extra: Partial<UsageTimelineRouteOptions> = {}) {
  const app = new Hono();
  registerUsageTimelineRoutes(app, {
    source,
    now: () => new Date(NOW).toISOString(),
    ...(dirs ? { dirs: { traceDir: traces, ...dirs } } : {}),
    ...extra,
  });
  return app;
}

async function get(app: Hono, path: string): Promise<{ res: Response; body: TimelineResponse }> {
  const res = await app.request(path);
  return { res, body: (await res.json()) as TimelineResponse };
}

describe("GET /api/usage/timeline", () => {
  it("range 只放行 24h、7d、all，其他值當 7d；no-store；只有 GET", async () => {
    const app = build("github", {});
    for (const [q, want] of [
      ["24h", "24h"],
      ["all", "all"],
      ["7d", "7d"],
      ["30d", "7d"],
      ["", "7d"],
    ] as const) {
      const { res, body } = await get(app, `/api/usage/timeline?range=${q}`);
      expect(body.range).toBe(want);
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("no-store");
    }
    for (const m of ["POST", "PUT", "DELETE"]) {
      expect((await app.request("/api/usage/timeline", { method: m })).status).toBe(404);
    }
  });

  it("compare 不是正整數就丟掉；是的話選到那一次改動", async () => {
    const c1 = NOW - 5 * 24 * HOUR;
    const c2 = NOW - 2 * 24 * HOUR;
    const app = build("github", { localPath: "/x" }, {
      readChanges: () => ({
        state: "ok",
        changes: [
          { at: c1, items: [{ key: "parallel", from: "2", to: "3" }], title: "" },
          { at: c2, items: [{ key: "parallel", from: "3", to: "4" }], title: "" },
        ],
      }),
    });
    writeTrace("a.json", NOW - 6 * 24 * HOUR);
    for (const bad of ["abc", "-5", "0", "1.5", "1e9", "99999999999999999999"]) {
      const { body } = await get(app, `/api/usage/timeline?compare=${bad}`);
      expect(body.compare.state === "ok" && body.compare.at).toBe(new Date(c2).toISOString());
    }
    const { body } = await get(app, `/api/usage/timeline?compare=${c1}`);
    expect(body.compare.state === "ok" && body.compare.at).toBe(new Date(c1).toISOString());
  });

  it("沒有 seed 檔時回得出空狀態：派工紀錄 none、沒有改動", async () => {
    const timelineDir = join(root, "none-here");
    const { res, body } = await get(build("seed", { timelineDir }), "/api/usage/timeline");
    expect(res.status).toBe(200);
    expect(body.sources.dispatch.state).toBe("none");
    expect(body.sources.changes.state).toBe("ok");
    expect(body.changes.marks).toEqual([]);
    expect(body.usage.state).toBe("empty");
    expect(body.workers.points).toEqual([]);
    expect(body.compare.state).toBe("no-change");
  });

  it("seed 模式讀 seed/timeline 的檔；八個情境各有各的效果", async () => {
    const timelineDir = join(root, "timeline");
    mkdirSync(join(timelineDir, "traces"), { recursive: true });
    writeTrace("t.json", NOW - 2 * HOUR, 100, join(timelineDir, "traces"));
    writeTrace("t2.json", NOW - 3 * HOUR, 100, join(timelineDir, "traces"));
    writeFileSync(
      join(timelineDir, "rounds.jsonl"),
      rowLine(NOW - 2 * HOUR) + rowLine(NOW - HOUR, { halt: "usage-limit" }) + rowLine(NOW - 30 * MIN),
    );
    writeFileSync(join(timelineDir, "rounds-extreme.jsonl"), rowLine(NOW - HOUR, { halt: "weird" }));
    const change = (k: string) => [{ at: new Date(NOW - 3 * HOUR).toISOString(), items: [{ key: k, from: "1", to: "2" }] }];
    writeFileSync(join(timelineDir, "changes.json"), JSON.stringify(change("normal")));
    writeFileSync(join(timelineDir, "changes-few.json"), JSON.stringify(change("few")));
    writeFileSync(join(timelineDir, "changes-extreme.json"), JSON.stringify(change("extreme")));
    const app = build("seed", { timelineDir });
    const q = async (v: string) => (await get(app, `/api/usage/timeline?seed-timeline=${v}`)).body;

    const base = await q("");
    expect(base.sources.dispatch.state).toBe("ok");
    expect(base.usage.points.length).toBeGreaterThan(0);
    expect(base.workers.halts.some((h) => h.reason === "usage-limit")).toBe(true);
    expect(base.changes.marks[0]?.label).toContain("normal");

    const empty = await q("empty");
    expect(empty.usage.state).toBe("empty");
    expect(empty.sources.dispatch.state).toBe("ok");
    expect(empty.workers.points).toEqual([]);
    expect(empty.changes.marks.length).toBe(1);

    const single = await q("single");
    expect(single.workers.points.length).toBe(1);

    expect((await q("no-rounds-file")).sources.dispatch.state).toBe("none");
    expect((await q("fail-traces")).sources.traces.state).toBe("failed");
    expect((await q("fail-traces")).workers.state).toBe("ok");
    expect((await q("fail-dispatch")).sources.dispatch.state).toBe("failed");
    expect((await q("fail-dispatch")).usage.state).not.toBe("failed");
    expect((await q("fail-changes")).sources.changes.state).toBe("failed");
    expect((await q("few-samples")).changes.marks[0]?.label).toContain("few");
    const ex = await q("extreme");
    expect(ex.changes.marks[0]?.label).toContain("extreme");
    expect(ex.workers.halts.some((h) => h.reason === "other" && h.raw === "weird")).toBe(true);
    // 多個值用逗號接。
    expect((await q("single,fail-changes")).sources.changes.state).toBe("failed");
    // 不認得的值丟掉。
    expect((await q("bogus")).sources.dispatch.state).toBe("ok");
  });

  it("github 模式不看 seed-timeline", async () => {
    const roundsFile = join(root, "rounds.jsonl");
    writeFileSync(roundsFile, rowLine(NOW - HOUR));
    const app = build("github", { roundsFile }, { readChanges: () => ({ state: "ok", changes: [] }) });
    const { body } = await get(app, "/api/usage/timeline?seed-timeline=fail-dispatch,fail-traces,empty");
    expect(body.sources.dispatch.state).toBe("ok");
    expect(body.sources.traces.state).toBe("ok");
    expect(body.workers.points.length).toBe(1);
  });

  it("一塊壞了其他塊照回，整條仍 200：動作紀錄目錄不存在", async () => {
    const roundsFile = join(root, "rounds.jsonl");
    writeFileSync(roundsFile, rowLine(NOW - HOUR));
    const app = build("github", { traceDir: join(root, "missing"), roundsFile, localPath: "/x" }, {
      readChanges: () => ({ state: "failed" }),
    });
    const { res, body } = await get(app, "/api/usage/timeline");
    expect(res.status).toBe(200);
    expect(body.sources.traces.state).toBe("failed");
    expect(body.usage.state).toBe("failed");
    expect(body.sources.changes.state).toBe("failed");
    expect(body.workers.points.length).toBe(1);
    expect(body.machine.points.length).toBe(1);
  });

  it("沒給 dirs：整條 200，各來源讀不到", async () => {
    const { res, body } = await get(build("github"), "/api/usage/timeline");
    expect(res.status).toBe(200);
    expect(body.sources.traces.state).toBe("failed");
    expect(body.sources.dispatch.state).toBe("failed");
  });

  it("minRemaining 與 round_log_days 讀 factory.json；缺或壞用 500 與 30", async () => {
    const roundsFile = join(root, "rounds.jsonl");
    writeFileSync(roundsFile, rowLine(NOW - HOUR));
    const configFile = join(root, "factory.json");
    const run = async (json: string | null) => {
      if (json !== null) writeFileSync(configFile, json);
      const app = build("github", { roundsFile, configFile, localPath: "/x" }, {
        cache: createFsCache(),
        readChanges: () => ({ state: "ok", changes: [] }),
      });
      return (await get(app, "/api/usage/timeline")).body;
    };
    let body = await run(JSON.stringify({ dispatch: { github_min_remaining: 1000, round_log_days: 14 } }));
    expect(body.quota.threshold).toBe(4000);
    expect(body.sources.dispatch.keep_days).toBe(14);
    body = await run(JSON.stringify({ dispatch: { github_min_remaining: -1, round_log_days: "x" } }));
    expect(body.quota.threshold).toBe(4500);
    expect(body.sources.dispatch.keep_days).toBe(30);
    body = await run("{ not json");
    expect(body.quota.threshold).toBe(4500);
    body = await run(JSON.stringify({}));
    expect(body.quota.threshold).toBe(4500);
    rmSync(configFile);
    body = await run(null);
    expect(body.quota.threshold).toBe(4500);
    expect(body.sources.dispatch.keep_days).toBe(30);
  });

  it("回應裡沒有路徑與 commit 標題；標題只在解析不出設定項時出現", async () => {
    writeTrace("a.json", NOW - HOUR);
    const roundsFile = join(root, "rounds.jsonl");
    writeFileSync(roundsFile, rowLine(NOW - HOUR));
    const app = build("github", { roundsFile, localPath: root }, {
      readChanges: () => ({
        state: "ok",
        changes: [
          { at: NOW - 2 * HOUR, items: [{ key: "parallel", from: "1", to: "2" }], title: "" },
          { at: NOW - 3 * HOUR, items: [], title: "SECRET-TITLE" },
        ],
      }),
    });
    const text = await (await app.request("/api/usage/timeline")).text();
    expect(text).not.toContain(root);
    expect(text).not.toContain("/");
    const body = JSON.parse(text) as TimelineResponse;
    expect(body.changes.marks.map((m) => m.fallback_title)).toEqual(["SECRET-TITLE", null]);
  });

  it("4 萬行派工紀錄：每張圖 ≤ 240 點、停派 ≤ 300 段、整份小於 200 KB", async () => {
    const roundsFile = join(root, "rounds.jsonl");
    const lines: string[] = [];
    for (let i = 0; i < 40_000; i += 1) {
      lines.push(rowLine(NOW - (40_000 - i) * MIN, { halt: Math.floor(i / 3) % 2 === 0 ? "usage-limit" : "" }).trimEnd());
    }
    writeFileSync(roundsFile, lines.join("\n") + "\n");
    const app = build("github", { roundsFile, localPath: "/x" }, { readChanges: () => ({ state: "ok", changes: [] }) });
    const res = await app.request("/api/usage/timeline?range=all");
    const text = await res.text();
    expect(text.length).toBeLessThan(200 * 1024);
    const body = JSON.parse(text) as TimelineResponse;
    expect(body.workers.points.length).toBeLessThanOrEqual(240);
    expect(body.quota.points.length).toBeLessThanOrEqual(240);
    expect(body.machine.points.length).toBeLessThanOrEqual(240);
    expect(body.workers.halts.length).toBeLessThanOrEqual(300);
  }, 30_000);
});

// 真的 seed/（usage-timeline 3.1）：seed 模式讀得到 seed/timeline/，八個情境各自生效。
describe("seed/timeline 初始資料", () => {
  const seedDir = join(__dirname, "..", "..", "..", "seed");
  const seedApp = () =>
    build("seed", {
      traceDir: join(seedDir, "traces"),
      timelineDir: join(seedDir, "timeline"),
    }, { cache: createFsCache() });
  const q = (v = "") => `/api/usage/timeline?range=7d${v ? `&seed-timeline=${v}` : ""}`;

  it("預設：7 天以上的用量、3 段以上停派、2 次以上改動、比較選最近一次", async () => {
    const { body } = await get(seedApp(), q());
    expect(body.sources.traces.state).toBe("ok");
    expect(body.sources.dispatch.state).toBe("ok");
    expect(body.usage.state).toBe("ok");
    expect(body.usage.points.filter((p) => p.tokens !== null).length).toBeGreaterThanOrEqual(7);
    expect(body.workers.halts.length).toBeGreaterThanOrEqual(3);
    expect(body.workers.points).toContain(null);
    expect(body.changes.marks.length).toBeGreaterThanOrEqual(2);
    expect(body.compare.state).toBe("ok");
  });

  it("八個情境：各自讀到該有的結果", async () => {
    const app = seedApp();
    const of = async (v: string) => (await get(app, q(v))).body;
    expect((await of("empty")).usage.state).toBe("empty");
    expect((await of("single")).usage.points.filter((p) => p.tokens !== null).length).toBe(1);
    expect((await of("no-rounds-file")).sources.dispatch.state).toBe("none");
    expect((await of("fail-traces")).sources.traces.state).toBe("failed");
    expect((await of("fail-dispatch")).sources.dispatch.state).toBe("failed");
    expect((await of("fail-changes")).sources.changes.state).toBe("failed");
    const few = await of("few-samples");
    expect(few.changes.marks.length).toBe(1);
    const ext = await of("extreme");
    expect(ext.changes.marks.length).toBeGreaterThan(12);
    expect(ext.workers.halt_truncated).toBe(true);
    expect(ext.workers.halts.length).toBeLessThanOrEqual(300);
  });
});

describe("請求預算", () => {
  it("120 秒、每 30 秒一次：動作紀錄檔 ≤ 1 次、派工紀錄沒變讀 0 位元組、git ≤ 2 次、三條路由共用動作紀錄", async () => {
    for (let i = 0; i < 5; i += 1) writeTrace(`t${i}.json`, NOW - (i + 1) * HOUR);
    const roundsFile = join(root, "rounds.jsonl");
    writeFileSync(roundsFile, rowLine(NOW - 3 * HOUR) + rowLine(NOW - 2 * HOUR));

    const reads = new Map<string, number>();
    const cache = createFsCache({
      fs: {
        readFileSync: ((p: string, ...rest: unknown[]) => {
          reads.set(String(p), (reads.get(String(p)) ?? 0) + 1);
          return (readFileSync as (...a: unknown[]) => unknown)(p, ...rest);
        }) as typeof readFileSync,
      },
    });
    let bytes = 0;
    const readDispatch = createDispatchReader({
      lstatSync: (p) => lstatSync(p),
      openSync: (p) => openSync(p, "r"),
      readSync: (fd, buf, off, len, pos) => {
        const n = readSync(fd, buf, off, len, pos);
        bytes += n;
        return n;
      },
      closeSync: (fd) => closeSync(fd),
    });
    let gitCalls = 0;
    const runGit = () => {
      gitCalls += 1;
      return `\x1e${Math.floor((NOW - 2 * 24 * HOUR) / 1000)}\x1f改設定\n-    "parallel": 2,\n+    "parallel": 3,\n`;
    };
    let clock = NOW;
    const now = () => new Date(clock).toISOString();

    const app = new Hono();
    const dirs = { traceDir: traces, roundsFile, localPath: "/x" };
    registerUsageRoutes(app, { source: "github", now, dirs: { ...dirs, runningFile: join(root, "r.json"), outcomeFile: join(root, "o.json") }, cache });
    registerUsageWhereRoutes(app, { source: "github", now, dirs: { traceDir: traces }, cache });
    registerUsageTimelineRoutes(app, {
      source: "github",
      now,
      dirs,
      cache,
      readDispatch,
      readChanges: createConfigChangeReader(),
      runGit,
    });

    let firstBytes = 0;
    // 0、30、60、90 秒四次，涵蓋 120 秒。
    for (let i = 0; i < 4; i += 1) {
      await app.request("/api/usage");
      await app.request("/api/usage/where");
      const res = await app.request("/api/usage/timeline");
      expect(res.status).toBe(200);
      expect((await res.text()).length).toBeLessThan(200 * 1024);
      if (i === 0) firstBytes = bytes;
      clock += 30_000;
    }
    // 派工紀錄沒變：第一次之後一個位元組都沒再讀。
    expect(firstBytes).toBeGreaterThan(0);
    expect(bytes).toBe(firstBytes);
    expect(gitCalls).toBeLessThanOrEqual(2);
    for (let i = 0; i < 5; i += 1) expect(reads.get(join(traces, `t${i}.json`)) ?? 0).toBeLessThanOrEqual(1);

    // 派工紀錄變大：只讀新增的那一段。
    const added = rowLine(NOW - HOUR);
    appendFileSync(roundsFile, added);
    await app.request("/api/usage/timeline");
    expect(bytes - firstBytes).toBeGreaterThan(0);
    // 新增的那一段，加確認檔頭沒換的第一行。不是整份。
    expect(bytes - firstBytes).toBeLessThanOrEqual(Buffer.byteLength(added) * 2);
    expect(bytes - firstBytes).toBeLessThan(firstBytes + Buffer.byteLength(added));
  });
});
