import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import type { QuotaResponse } from "../../shared/model.ts";
import type { OctokitLike } from "../source/github.ts";
import { createQuotaOctokit, createQuotaTracker } from "../source/quota.ts";
import { registerQuotaRoutes, SEED_QUOTA_MINUTES } from "./quota.ts";

const NOW = "2026-12-10T08:00:00.000Z";
const RESET_SEC = Math.floor(Date.parse(NOW) / 1000) + 600;

function setup(source: "github" | "seed") {
  let requests = 0;
  const inner: OctokitLike = {
    request: async () => {
      requests++;
      return { data: [], headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(RESET_SEC) } };
    },
  };
  const tracker = createQuotaTracker(() => Date.parse(NOW));
  const octokit = createQuotaOctokit(inner, tracker);
  const app = new Hono();
  registerQuotaRoutes(app, { source, tracker, now: () => NOW });
  return { app, octokit, requests: () => requests };
}

async function get(app: Hono, qs = ""): Promise<QuotaResponse> {
  const res = await app.request(`/api/quota${qs}`);
  expect(res.status).toBe(200);
  return (await res.json()) as QuotaResponse;
}

describe("GET /api/quota", () => {
  it("打 100 次，假 octokit 的請求次數是 0", async () => {
    const { app, requests } = setup("github");
    for (let i = 0; i < 100; i++) await get(app);
    expect(requests()).toBe(0);
  });

  it("沒有任何請求回過：quota 是 null", async () => {
    const { app } = setup("github");
    expect(await get(app)).toEqual({ quota: null });
  });

  it("github 模式回記錄的真實值，帶 ?seed-quota=low 也不理", async () => {
    const { app, octokit } = setup("github");
    await octokit.request("GET /x");
    const expected = { quota: { state: "out", remaining: 0, reset_at: new Date(RESET_SEC * 1000).toISOString() } };
    expect(await get(app)).toEqual(expected);
    expect(await get(app, "?seed-quota=low")).toEqual(expected);
    expect(await get(app, "?seed-quota=out")).toEqual(expected);
  });

  it("github 模式記錄是 null 時，?seed-quota=out 仍是 null", async () => {
    const { app } = setup("github");
    expect(await get(app, "?seed-quota=out")).toEqual({ quota: null });
  });

  it("seed 模式帶 low、out 回固定的假額度，reset_at 是現在加 38 分鐘", async () => {
    const { app } = setup("seed");
    const reset_at = new Date(Date.parse(NOW) + SEED_QUOTA_MINUTES * 60_000).toISOString();
    expect(SEED_QUOTA_MINUTES).toBe(38);
    expect(await get(app, "?seed-quota=low")).toEqual({ quota: { state: "low", remaining: 312, reset_at } });
    expect(await get(app, "?seed-quota=out")).toEqual({ quota: { state: "out", remaining: 0, reset_at } });
  });

  it("seed 模式不帶或帶不認得的值回 { quota: null }", async () => {
    const { app } = setup("seed");
    expect(await get(app)).toEqual({ quota: null });
    expect(await get(app, "?seed-quota=bogus")).toEqual({ quota: null });
  });

  it("沒給記錄時回 { quota: null }", async () => {
    const app = new Hono();
    registerQuotaRoutes(app, { source: "github", now: () => NOW });
    expect(await get(app)).toEqual({ quota: null });
  });

  it("contract.json 的 preview.scenarios 登記了 low 與 out，值與路由認的一致", async () => {
    const root = resolve(import.meta.dirname, "..", "..", "..");
    const contract = JSON.parse(readFileSync(join(root, ".factory", "contract.json"), "utf8")) as {
      preview: { scenarios: { how: string; from: string }[] };
    };
    const { app } = setup("seed");
    for (const value of ["low", "out"] as const) {
      const hit = contract.preview.scenarios.filter((s) => s.how.includes(`?seed-quota=${value}`));
      expect(hit).toHaveLength(1);
      expect(hit[0]?.from).toBe("specs/disk-read-cache/");
      expect((await get(app, `?seed-quota=${value}`)).quota?.state).toBe(value);
    }
  });

  it("回應不能被快取", async () => {
    const { app } = setup("github");
    expect((await app.request("/api/quota")).headers.get("Cache-Control")).toBe("no-store");
  });
});
