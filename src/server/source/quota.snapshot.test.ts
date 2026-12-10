import { describe, expect, it } from "vitest";
import type { OctokitLike } from "./github.ts";
import { createQuotaOctokit, createQuotaTracker } from "./quota.ts";

const RESET_SEC = 1_800_000_000;
const RESET_ISO = new Date(RESET_SEC * 1000).toISOString();
const before = RESET_SEC * 1000 - 60_000;

function hdr(remaining: unknown, limit: unknown, resource?: string, reset: unknown = RESET_SEC) {
  const h: Record<string, unknown> = {
    "x-ratelimit-remaining": remaining,
    "x-ratelimit-limit": limit,
    "x-ratelimit-reset": reset,
  };
  if (resource !== undefined) h["x-ratelimit-resource"] = resource;
  return h;
}

const NONE = { state: "none" } as const;

describe("QuotaTracker.snapshot", () => {
  it("沒看過任何回應：兩條都是 none", () => {
    const t = createQuotaTracker(() => before);
    expect(t.snapshot()).toEqual({ rest: NONE, graphql: NONE });
  });

  it("core 與沒有資源標頭的回應只進 rest", () => {
    const t = createQuotaTracker(() => before);
    t.observe(hdr("4000", "5000", "core"));
    expect(t.snapshot()).toEqual({
      rest: { state: "ok", remaining: 4000, limit: 5000, reset_at: RESET_ISO },
      graphql: NONE,
    });
    t.observe(hdr("3999", "5000"));
    expect(t.snapshot().rest).toEqual({ state: "ok", remaining: 3999, limit: 5000, reset_at: RESET_ISO });
    expect(t.snapshot().graphql).toEqual(NONE);
  });

  it("graphql 的回應只進 graphql", () => {
    const t = createQuotaTracker(() => before);
    t.observe(hdr("4500", "5000", "graphql"));
    expect(t.snapshot()).toEqual({
      rest: NONE,
      graphql: { state: "ok", remaining: 4500, limit: 5000, reset_at: RESET_ISO },
    });
  });

  it("search 等其他資源兩邊都不進，也不蓋掉已有的", () => {
    const t = createQuotaTracker(() => before);
    t.observe(hdr("10", "30", "search"));
    expect(t.snapshot()).toEqual({ rest: NONE, graphql: NONE });
    t.observe(hdr("4000", "5000", "core"));
    t.observe(hdr("10", "30", "search"));
    expect(t.snapshot().rest).toEqual({ state: "ok", remaining: 4000, limit: 5000, reset_at: RESET_ISO });
  });

  it("缺 remaining、reset 或 limit 的回應不改 snapshot", () => {
    const t = createQuotaTracker(() => before);
    t.observe(hdr("4000", "5000", "core"));
    const a = t.snapshot();
    t.observe({ "x-ratelimit-limit": "5000", "x-ratelimit-reset": RESET_SEC });
    t.observe({ "x-ratelimit-remaining": "1", "x-ratelimit-reset": RESET_SEC });
    t.observe({ "x-ratelimit-remaining": "1", "x-ratelimit-limit": "5000" });
    t.observe(hdr("1", "abc"));
    t.observe(undefined);
    expect(t.snapshot()).toEqual(a);
  });

  it("重置時間已過回 none", () => {
    let clock = before;
    const t = createQuotaTracker(() => clock);
    t.observe(hdr("100", "5000", "core"));
    t.observe(hdr("100", "5000", "graphql"));
    expect(t.snapshot().rest.state).toBe("ok");
    clock = RESET_SEC * 1000;
    expect(t.snapshot()).toEqual({ rest: NONE, graphql: NONE });
  });

  it("current() 只看最後一次帶 remaining 與 reset 的回應，與資源無關（照舊）", () => {
    const t = createQuotaTracker(() => before);
    t.observe(hdr("10", "30", "search"));
    expect(t.current()?.remaining).toBe(10);
  });

  it("snapshot() 不呼叫 octokit", () => {
    const tracker = createQuotaTracker(() => before);
    let calls = 0;
    const inner: OctokitLike = {
      request: async () => {
        calls += 1;
        return { data: null, headers: hdr("1", "5000", "core") };
      },
    };
    createQuotaOctokit(inner, tracker);
    tracker.snapshot();
    tracker.snapshot();
    expect(calls).toBe(0);
  });
});
