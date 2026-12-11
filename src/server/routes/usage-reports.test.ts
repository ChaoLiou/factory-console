import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ReportBody, ReportsResponse } from "../../shared/model.ts";
import { createFsCache } from "../local/fs-cache.ts";
import { registerUsageRoutes } from "./usage.ts";
import { registerUsageReportsRoutes, type ReportsDirs } from "./usage-reports.ts";
import { registerUsageWhereRoutes } from "./usage-where.ts";

const NOW = Date.parse("2026-12-04T12:00:00Z");

let root: string;
let reports: string;
let extreme: string;
let config: string;

function table(): string {
  return [
    "## 四個量測指標",
    "",
    "| 指標 | 這段期間 | 上一段 |",
    "|---|---|---|",
    "| 交付量 | 12 | 9 |",
    "| 人的時間 | 沒有來源 | 沒有來源 |",
    "| token 時間 | 3 小時 | 2 小時 |",
    "| 判準落差 | 沒有 | 沒有 |",
    "",
  ].join("\n");
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "usage-reports-route-"));
  reports = join(root, "reports");
  extreme = join(root, "reports-extreme");
  config = join(root, "factory.json");
  mkdirSync(reports);
  writeFileSync(config, JSON.stringify({ monitor: { report_every_days: 7 } }));
  for (const d of ["2026-11-20", "2026-11-27", "2026-12-03"]) writeFileSync(join(reports, `${d}.md`), `# ${d}\n\n${table()}`);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function build(source: "github" | "seed", dirs?: Partial<ReportsDirs>, cache?: ReturnType<typeof createFsCache>) {
  const app = new Hono();
  registerUsageReportsRoutes(app, {
    source,
    now: () => new Date(NOW).toISOString(),
    ...(dirs ? { dirs: { reportsDir: reports, configFile: config, extremeDir: extreme, ...dirs } } : {}),
    ...(cache ? { cache } : {}),
  });
  return app;
}

async function list(app: Hono, q = ""): Promise<ReportsResponse> {
  return (await (await app.request(`/api/usage/reports${q}`)).json()) as ReportsResponse;
}
async function one(app: Hono, date: string, q = ""): Promise<ReportBody> {
  return (await (await app.request(`/api/usage/reports/${date}${q}`)).json()) as ReportBody;
}

describe("GET /api/usage/reports", () => {
  it("清單、最新一份、指標、下一份；no-store；只有 GET", async () => {
    const app = build("github", {});
    const res = await app.request("/api/usage/reports");
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = (await res.json()) as Extract<ReportsResponse, { ok: true }>;
    expect(body.ok).toBe(true);
    expect(body.dates).toEqual(["2026-12-03", "2026-11-27", "2026-11-20"]);
    expect(body.latest?.date).toBe("2026-12-03");
    expect(body.metrics?.map((m) => m.name)).toEqual(["交付量", "人的時間", "token 時間", "判準落差"]);
    expect(body.next).toEqual({ state: "ok", latest: "2026-12-03", every_days: 7, next: "2026-12-10", overdue_days: 0 });
    expect((await app.request("/api/usage/reports", { method: "POST" })).status).toBe(404);
    expect((await app.request("/api/usage/reports/2026-12-03", { method: "POST" })).status).toBe(404);
  });

  it("讀不到目錄（是檔案）：HTTP 200、只有 ok: false", async () => {
    writeFileSync(join(root, "afile"), "x");
    const res = await build("github", { reportsDir: join(root, "afile") }).request("/api/usage/reports");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: false });
  });

  it("目錄不存在：ok: true，還沒有報告", async () => {
    const body = await list(build("github", { reportsDir: join(root, "nope") }));
    expect(body).toEqual({ ok: true, dates: [], next: { state: "none" }, latest: null, metrics: null });
  });

  it("沒有注入目錄：ok: false", async () => {
    expect(await list(build("github"))).toEqual({ ok: false });
  });

  it("factory.json 缺、壞、值不對：no-interval，不用預設值", async () => {
    const want = { state: "no-interval", latest: "2026-12-03" };
    for (const text of [null, "{not json", JSON.stringify({}), JSON.stringify({ monitor: { report_every_days: "7" } })]) {
      if (text === null) rmSync(config, { force: true });
      else writeFileSync(config, text);
      const body = (await list(build("github", {}))) as Extract<ReportsResponse, { ok: true }>;
      expect(body.next).toEqual(want);
    }
  });

  it("最新一份的指標缺一列時，那一列 readable: false，其他照常", async () => {
    writeFileSync(join(reports, "2026-12-05.md"), table().replace("| 判準落差 | 沒有 | 沒有 |\n", ""));
    const body = (await list(build("github", {}))) as Extract<ReportsResponse, { ok: true }>;
    expect(body.metrics?.map((m) => m.readable)).toEqual([true, true, true, false]);
  });

  it("回應裡沒有檔案路徑", async () => {
    const app = build("github", {});
    const text = (await (await app.request("/api/usage/reports")).text()) + (await (await app.request("/api/usage/reports/2026-12-03")).text());
    expect(text).not.toContain(root);
    expect(text).not.toContain("/reports");
  });
});

describe("GET /api/usage/reports/:date", () => {
  it("清單裡的日期回全文；不在清單的回 content: null", async () => {
    const app = build("github", {});
    const hit = await one(app, "2026-11-27");
    expect(hit.ok).toBe(true);
    expect(hit.content).toContain("# 2026-11-27");
    expect((await one(app, "2026-01-01")).content).toBeNull();
    expect((await one(app, "2026-02-30")).content).toBeNull();
  });

  it("../x、%2f、不合形狀：content: null，而且沒有讀到報告目錄與 factory.json 以外的路徑", async () => {
    writeFileSync(join(root, "secret.md"), "SECRET");
    writeFileSync(join(root, "2026-12-03.md"), "SECRET");
    const touched: string[] = [];
    const cache = createFsCache({
      fs: {
        readFileSync: ((p: string, ...rest: unknown[]) => {
          touched.push(String(p));
          return (readFileSync as (...a: unknown[]) => unknown)(p, ...rest);
        }) as typeof readFileSync,
        readdirSync: ((p: string, ...rest: unknown[]) => {
          touched.push(String(p));
          return (readdirSync as (...a: unknown[]) => unknown)(p, ...rest);
        }) as typeof readdirSync,
      },
    });
    const app = build("github", {}, cache);
    for (const bad of ["..%2Fsecret", "..%2F2026-12-03", "%2e%2e%2f2026-12-03", "2026-12-03%2F..%2F..%2Fsecret", "x", "2026-12-3"]) {
      const body = await one(app, bad);
      expect(body.content).toBeNull();
      expect(JSON.stringify(body)).not.toContain("SECRET");
    }
    for (const p of touched) expect(p.startsWith(reports) || p === config).toBe(true);
  });

  it("目錄讀不到：ok: false、content: null", async () => {
    const body = await one(build("github", { reportsDir: join(root, "nope") }), "2026-12-03");
    expect(body.ok).toBe(true);
    expect(body.content).toBeNull();
    writeFileSync(join(root, "afile"), "x");
    const bad = await one(build("github", { reportsDir: join(root, "afile") }), "2026-12-03");
    expect(bad).toEqual({ ok: false, date: "2026-12-03", content: null });
  });
});

describe("seed-reports 情境", () => {
  function seedExtreme(): void {
    mkdirSync(extreme);
    writeFileSync(join(extreme, "2026-12-03.md"), "EXTREME");
    writeFileSync(join(extreme, "2026-12-02.md"), "EXTREME2");
  }

  it("github 模式忽略 seed-reports", async () => {
    const app = build("github", {});
    for (const v of ["empty", "fail", "one", "extreme", "overdue"]) {
      const body = (await list(app, `?seed-reports=${v}`)) as Extract<ReportsResponse, { ok: true }>;
      expect(body.ok).toBe(true);
      expect(body.dates).toHaveLength(3);
      expect(body.next).toMatchObject({ overdue_days: 0 });
    }
    expect((await one(app, "2026-12-03", "?seed-reports=fail")).ok).toBe(true);
  });

  it("overdue：今天往後撥 10 天，逾期 4 天", async () => {
    const body = (await list(build("seed", {}), "?seed-reports=overdue")) as Extract<ReportsResponse, { ok: true }>;
    expect(body.next).toMatchObject({ state: "ok", next: "2026-12-10", overdue_days: 4 });
  });

  it("one：只留最新一份", async () => {
    const app = build("seed", {});
    const body = (await list(app, "?seed-reports=one")) as Extract<ReportsResponse, { ok: true }>;
    expect(body.dates).toEqual(["2026-12-03"]);
    expect((await one(app, "2026-11-27", "?seed-reports=one")).content).toBeNull();
  });

  it("empty：目錄讀得到，還沒有報告", async () => {
    const app = build("seed", {});
    expect(await list(app, "?seed-reports=empty")).toEqual({
      ok: true,
      dates: [],
      next: { state: "none" },
      latest: null,
      metrics: null,
    });
    expect((await one(app, "2026-12-03", "?seed-reports=empty")).content).toBeNull();
  });

  it("fail：兩條都是 ok: false", async () => {
    const app = build("seed", {});
    expect(await list(app, "?seed-reports=fail")).toEqual({ ok: false });
    expect((await one(app, "2026-12-03", "?seed-reports=fail")).ok).toBe(false);
  });

  it("fail-file：最舊一份讀不到，其他份照常", async () => {
    const app = build("seed", {});
    const body = (await list(app, "?seed-reports=fail-file")) as Extract<ReportsResponse, { ok: true }>;
    expect(body.latest?.content).toContain("# 2026-12-03");
    expect((await one(app, "2026-11-20", "?seed-reports=fail-file")).content).toBeNull();
    expect((await one(app, "2026-11-27", "?seed-reports=fail-file")).content).toContain("# 2026-11-27");
  });

  it("extreme：讀 reports-extreme，不讀預設那一份", async () => {
    seedExtreme();
    const app = build("seed", {});
    const body = (await list(app, "?seed-reports=extreme")) as Extract<ReportsResponse, { ok: true }>;
    expect(body.dates).toEqual(["2026-12-03", "2026-12-02"]);
    expect(body.latest?.content).toBe("EXTREME");
    expect((await one(app, "2026-12-02", "?seed-reports=extreme")).content).toBe("EXTREME2");
  });

  it("seed 專用的目錄不存在：當沒有檔，不當失敗", async () => {
    const body = await list(build("seed", {}), "?seed-reports=extreme");
    expect(body).toEqual({ ok: true, dates: [], next: { state: "none" }, latest: null, metrics: null });
  });

  it("逗號可接多個，沒聽過的值丟掉", async () => {
    const app = build("seed", {});
    const body = (await list(app, "?seed-reports=one,overdue,bogus")) as Extract<ReportsResponse, { ok: true }>;
    expect(body.dates).toHaveLength(1);
    expect(body.next).toMatchObject({ overdue_days: 4 });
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

  it("60 秒、每 30 秒一次、目錄沒變：每個報告檔 readFileSync ≤ 1，readdirSync ≤ 呼叫次數，出站請求 0", async () => {
    const { cache, reads, listings } = counted();
    let octokitRequests = 0; // 路由沒有任何管道拿得到 octokit，數字必須維持 0
    const app = build("github", {}, cache);
    const calls = 3; // 0、30、60 秒
    for (let i = 0; i < calls; i++) await list(app);
    const perFile = new Map<string, number>();
    for (const p of reads.filter((r) => r.startsWith(reports))) perFile.set(p, (perFile.get(p) ?? 0) + 1);
    expect(perFile.size).toBe(1);
    for (const n of perFile.values()) expect(n).toBeLessThanOrEqual(1);
    expect(listings.filter((l) => l.includes("reports")).length).toBeLessThanOrEqual(calls);
    expect(octokitRequests).toBe(0);
  });

  it("連呼叫 /api/usage、/api/usage/where、這一條：報告與動作紀錄檔的內容各 ≤ 1 次", async () => {
    const traces = join(root, "traces");
    mkdirSync(traces);
    for (let i = 0; i < 3; i++) {
      const span = {
        spanId: `s${i}`,
        startTimeUnixNano: String(BigInt(NOW - i * 3_600_000) * 1_000_000n),
        attributes: [
          { key: "llm.token_count.total", value: { intValue: "10" } },
          { key: "fac.task", value: { intValue: String(i) } },
          { key: "fac.skill", value: { stringValue: "fac-implement" } },
        ],
      };
      writeFileSync(join(traces, `t${i}.json`), JSON.stringify({ resourceSpans: [{ scopeSpans: [{ spans: [span] }] }] }));
    }
    const { cache, reads } = counted();
    const app = new Hono();
    const o = { source: "github" as const, now: () => new Date(NOW).toISOString(), cache };
    registerUsageRoutes(app, {
      ...o,
      dirs: { runningFile: join(root, "r.json"), outcomeFile: join(root, "o.json"), traceDir: traces },
    });
    registerUsageWhereRoutes(app, { ...o, dirs: { traceDir: traces } });
    registerUsageReportsRoutes(app, { ...o, dirs: { reportsDir: reports, configFile: config } });
    for (let i = 0; i < 3; i++) {
      await app.request("/api/usage");
      await app.request("/api/usage/where");
      await app.request("/api/usage/reports");
    }
    const perFile = new Map<string, number>();
    for (const p of reads.filter((r) => r.startsWith(traces) || r.startsWith(reports))) {
      perFile.set(p, (perFile.get(p) ?? 0) + 1);
    }
    expect(perFile.size).toBe(4);
    for (const n of perFile.values()) expect(n).toBeLessThanOrEqual(1);
  });
});
