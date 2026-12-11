import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WeeklyResponse } from "../../shared/model.ts";
import { createFsCache } from "../local/fs-cache.ts";
import { registerUsageWhereRoutes } from "./usage-where.ts";
import { registerUsageWeeklyRoutes, SEED_WEEKLY_VALUES, type WeeklyDirs } from "./usage-weekly.ts";

const NOW = Date.parse("2026-12-11T12:00:00Z");
const DAY = 86_400_000;

let root: string;
let traces: string;
let dirs: WeeklyDirs;
let seq = 0;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "usage-weekly-route-"));
  traces = join(root, "traces");
  mkdirSync(traces);
  seq = 0;
  dirs = {
    traceDir: traces,
    configFile: join(root, "factory.json"),
    roundsFile: join(root, "dispatch-rounds.jsonl"),
    logFile: join(root, "factory-log.md"),
    localPath: root,
  };
  writeFileSync(dirs.configFile!, JSON.stringify({ monitor: { outliers: { ratio_to_median: 2, min_runs: 3 } } }));
  const rows: string[] = [];
  for (let i = 0; i < 6 * 24; i++) {
    const at = new Date(NOW - 6 * DAY + i * 3_600_000).toISOString();
    rows.push(JSON.stringify({ at, running: 1, halt: i % 10 === 0 ? "usage-limit" : null }));
  }
  writeFileSync(dirs.roundsFile!, rows.join("\n") + "\n");
  writeFileSync(
    dirs.logFile!,
    ["# 帳本", "", "## 帳", "", "| 日期 | 誰 | 訊號 |", "|---|---|---|", "| 2026-12-09 | 廠主 | 改了一條規則 |", ""].join("\n"),
  );
  for (let i = 0; i < 25; i++) {
    writeTrace(`r${i}.json`, { at: NOW - 3 * DAY + i * 3_600_000, tokens: 1000 + i, task: 100 + (i % 7), skill: "fac-implement" });
  }
  writeTrace("secret.json", { at: NOW - DAY, tokens: 5, task: 1, skill: "fac-review", extra: "TOOL-OUTPUT-XYZ" });
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  vi.restoreAllMocks();
});

interface SpanOpts {
  at: number;
  tokens?: number;
  task?: number;
  skill?: string;
  extra?: string;
}

function writeTrace(name: string, o: SpanOpts): void {
  seq += 1;
  const attributes: unknown[] = [];
  if (o.tokens !== undefined) attributes.push({ key: "llm.token_count.total", value: { intValue: String(o.tokens) } });
  if (o.task !== undefined) attributes.push({ key: "fac.task", value: { intValue: String(o.task) } });
  if (o.skill !== undefined) attributes.push({ key: "fac.skill", value: { stringValue: o.skill } });
  if (o.extra !== undefined) attributes.push({ key: "input.value", value: { stringValue: o.extra } });
  const span = {
    spanId: `s${seq}`,
    startTimeUnixNano: String(BigInt(o.at) * 1_000_000n),
    endTimeUnixNano: String(BigInt(o.at + 60_000) * 1_000_000n),
    attributes,
  };
  writeFileSync(join(traces, name), JSON.stringify({ resourceSpans: [{ scopeSpans: [{ spans: [span] }] }] }));
}

type Opts = Partial<Parameters<typeof registerUsageWeeklyRoutes>[1]>;

function build(source: "github" | "seed", opts: Opts = {}) {
  const app = new Hono();
  registerUsageWeeklyRoutes(app, {
    source,
    now: () => new Date(NOW).toISOString(),
    dirs,
    runGit: () => "",
    ...opts,
  });
  return app;
}

async function get(app: Hono, path = "/api/usage/weekly"): Promise<{ res: Response; body: WeeklyResponse; text: string }> {
  const res = await app.request(path);
  const text = await res.text();
  return { res, body: JSON.parse(text) as WeeklyResponse, text };
}

describe("GET /api/usage/weekly", () => {
  it("HTTP 200、no-store、只有 GET，三題都有", async () => {
    const app = build("github");
    const { res, body } = await get(app);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(body.upgrade.ok).toBe(true);
    expect(body.better.ok).toBe(true);
    expect(body.focus.ok).toBe(true);
    expect(body.week.to).toBe("2026-12-11T12:00:00.000Z");
    expect((await app.request("/api/usage/weekly", { method: "POST" })).status).toBe(404);
  });

  it("一題丟錯：另外兩題照回", async () => {
    const app = build("github", {
      compute: {
        better: () => {
          throw new Error("boom");
        },
      },
    });
    const { body } = await get(app);
    expect(body.better).toEqual({ ok: false });
    expect(body.upgrade.ok).toBe(true);
    expect(body.focus.ok).toBe(true);
  });

  it("目錄不存在：三題都是 { ok: false }，HTTP 200", async () => {
    const { res, body } = await get(build("github", { dirs: { ...dirs, traceDir: join(root, "nope") } }));
    expect(res.status).toBe(200);
    expect(body.upgrade).toEqual({ ok: false });
    expect(body.better).toEqual({ ok: false });
    expect(body.focus).toEqual({ ok: false });
  });

  it("沒給 dirs：三題都是 { ok: false }", async () => {
    const { body } = await get(build("github", { dirs: undefined }));
    expect(body.upgrade).toEqual({ ok: false });
  });

  it("回應序列化後找不到動作紀錄的內容、路徑", async () => {
    const { text } = await get(build("github"));
    expect(text).not.toContain("TOOL-OUTPUT-XYZ");
    expect(text).not.toContain(root);
    expect(text).not.toContain("usage-weekly-route-");
  });

  it("github 模式不打網路（沒有任何 octokit 呼叫）", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    try {
      await get(build("github"));
    } finally {
      vi.unstubAllGlobals();
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("請求預算（design 第 9 節）", () => {
  it("60 秒每 30 秒呼叫、檔案沒變：每個檔 readFileSync ≤ 1、git log ≤ 1", async () => {
    const reads = new Map<string, number>();
    const cache = createFsCache({
      fs: {
        readFileSync: ((p: string, ...rest: unknown[]) => {
          reads.set(String(p), (reads.get(String(p)) ?? 0) + 1);
          return (readFileSync as (...a: unknown[]) => unknown)(p, ...rest);
        }) as typeof readFileSync,
      },
    });
    let git = 0;
    let t = NOW;
    const app = build("github", {
      cache,
      now: () => new Date(t).toISOString(),
      runGit: () => {
        git += 1;
        return "";
      },
    });
    for (let i = 0; i < 3; i++) {
      t = NOW + i * 30_000;
      const { body } = await get(app);
      expect(body.upgrade.ok).toBe(true);
    }
    expect(git).toBeLessThanOrEqual(1);
    const files = [...reads.entries()].filter(([p]) => p.startsWith(root) || p.includes("usage-weekly-route-"));
    expect(files.length).toBeGreaterThan(25);
    for (const [p, n] of files) expect(n, p).toBeLessThanOrEqual(1);
    for (const name of ["dispatch-rounds.jsonl", "factory-log.md", "factory.json"]) {
      const hit = files.find(([p]) => p.endsWith(name));
      expect(hit, name).toBeDefined();
    }
  });

  it("連呼叫 where 與 weekly：動作紀錄檔內容仍 ≤ 1 次", async () => {
    const reads = new Map<string, number>();
    const cache = createFsCache({
      fs: {
        readFileSync: ((p: string, ...rest: unknown[]) => {
          reads.set(String(p), (reads.get(String(p)) ?? 0) + 1);
          return (readFileSync as (...a: unknown[]) => unknown)(p, ...rest);
        }) as typeof readFileSync,
      },
    });
    const app = new Hono();
    const now = () => new Date(NOW).toISOString();
    registerUsageWhereRoutes(app, { source: "github", now, dirs: { traceDir: traces, configFile: dirs.configFile! }, cache });
    registerUsageWeeklyRoutes(app, { source: "github", now, dirs, cache, runGit: () => "" });
    for (let i = 0; i < 2; i++) {
      await app.request("/api/usage/where");
      await app.request("/api/usage/weekly");
    }
    const traceReads = [...reads.entries()].filter(([p]) => p.includes("/traces/"));
    expect(traceReads.length).toBeGreaterThan(25);
    for (const [p, n] of traceReads) expect(n, p).toBeLessThanOrEqual(1);
  });

  it("檔案變了才重算", async () => {
    let git = 0;
    const app = build("github", {
      runGit: () => {
        git += 1;
        return "";
      },
    });
    await get(app);
    await get(app);
    expect(git).toBe(1);
    writeTrace("new.json", { at: NOW - 1000, tokens: 9, task: 3, skill: "fac-spec" });
    await get(app);
    expect(git).toBe(2);
  });
});

describe("seed 模式", () => {
  function seedFile(): string {
    const mk = (marker: string): WeeklyResponse => ({
      now: marker,
      week: { from: marker, to: marker },
      prev: { from: marker, to: marker },
      upgrade: { ok: false },
      better: { ok: false },
      focus: { ok: false },
    });
    const doc: Record<string, WeeklyResponse> = {};
    for (const k of ["default", ...SEED_WEEKLY_VALUES]) doc[k] = mk(k);
    const f = join(root, "weekly.json");
    writeFileSync(f, JSON.stringify(doc));
    return f;
  }

  it("回指定的情境；不認得的值回預設", async () => {
    const app = build("seed", { dirs: { ...dirs, seedFile: seedFile() } });
    expect((await get(app)).body.now).toBe("default");
    expect((await get(app, "/api/usage/weekly?seed-weekly=thin")).body.now).toBe("thin");
    expect((await get(app, "/api/usage/weekly?seed-weekly=fail-focus")).body.now).toBe("fail-focus");
    expect((await get(app, "/api/usage/weekly?seed-weekly=nope")).body.now).toBe("default");
    expect((await get(app, "/api/usage/weekly?seed-weekly=__proto__")).body.now).toBe("default");
  });

  it("seed 模式不讀真實的紀錄", async () => {
    const reads: string[] = [];
    const cache = createFsCache({
      fs: {
        readFileSync: ((p: string, ...rest: unknown[]) => {
          reads.push(String(p));
          return (readFileSync as (...a: unknown[]) => unknown)(p, ...rest);
        }) as typeof readFileSync,
      },
    });
    await get(build("seed", { cache, dirs: { ...dirs, seedFile: seedFile() } }));
    expect(reads.every((p) => p.endsWith("weekly.json"))).toBe(true);
  });

  it("seed 檔讀不到：三題 { ok: false }", async () => {
    const { body } = await get(build("seed", { dirs: { ...dirs, seedFile: join(root, "none.json") } }));
    expect(body.upgrade).toEqual({ ok: false });
    expect(body.focus).toEqual({ ok: false });
  });

  it("github 模式忽略 seed-weekly", async () => {
    const app = build("github", { dirs: { ...dirs, seedFile: seedFile() } });
    const { body } = await get(app, "/api/usage/weekly?seed-weekly=thin");
    expect(body.now).toBe("2026-12-11T12:00:00.000Z");
  });
});
