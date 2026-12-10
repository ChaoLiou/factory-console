import { describe, expect, it } from "vitest";
import type { OctokitLike } from "./github.ts";
import { createQuotaOctokit, createQuotaTracker, LOW_QUOTA } from "./quota.ts";

const RESET_SEC = 1_800_000_000;
const RESET_ISO = new Date(RESET_SEC * 1000).toISOString();
const before = RESET_SEC * 1000 - 60_000;

function hdr(remaining: unknown, reset: unknown = RESET_SEC): Record<string, unknown> {
  return { "x-ratelimit-remaining": remaining, "x-ratelimit-reset": reset };
}

describe("createQuotaTracker", () => {
  it("remaining 499 回 low、0 回 out、500 回 null", () => {
    const t = createQuotaTracker(() => before);
    t.observe(hdr("499"));
    expect(t.current()).toEqual({ state: "low", remaining: 499, reset_at: RESET_ISO });
    t.observe(hdr("0"));
    expect(t.current()).toEqual({ state: "out", remaining: 0, reset_at: RESET_ISO });
    t.observe(hdr("500"));
    expect(t.current()).toBeNull();
    expect(LOW_QUOTA).toBe(500);
  });

  it("reset_at 取自標頭，不隨控制台的時鐘變", () => {
    let clock = before;
    const t = createQuotaTracker(() => clock);
    t.observe(hdr("10"));
    const a = t.current()?.reset_at;
    clock = before + 30_000;
    expect(t.current()?.reset_at).toBe(a);
    expect(a).toBe(RESET_ISO);
  });

  it("缺 remaining、缺 reset、沒有標頭：不更新", () => {
    const t = createQuotaTracker(() => before);
    t.observe(undefined);
    t.observe({});
    t.observe({ "x-ratelimit-remaining": "0" });
    t.observe({ "x-ratelimit-reset": String(RESET_SEC) });
    t.observe(hdr("abc"));
    t.observe(hdr(""));
    expect(t.current()).toBeNull();
    t.observe(hdr("0"));
    t.observe({});
    t.observe({ "x-ratelimit-remaining": "9999" });
    expect(t.current()?.state).toBe("out");
  });

  it("out 之後時鐘走過 reset_at，current 回 null；下一次夠的回應也回 null", () => {
    let clock = before;
    const t = createQuotaTracker(() => clock);
    t.observe(hdr("0"));
    expect(t.current()?.state).toBe("out");
    clock = RESET_SEC * 1000 + 1;
    expect(t.current()).toBeNull();
    t.observe(hdr("5000"));
    expect(t.current()).toBeNull();
  });

  it("認數字型別的標頭值", () => {
    const t = createQuotaTracker(() => before);
    t.observe(hdr(3, RESET_SEC));
    expect(t.current()?.remaining).toBe(3);
  });
});

describe("createQuotaOctokit", () => {
  function wrap(respond: () => Promise<{ data: unknown; headers?: Record<string, unknown> }>) {
    const tracker = createQuotaTracker(() => before);
    const inner: OctokitLike = { request: respond };
    return { tracker, octokit: createQuotaOctokit(inner, tracker) };
  }

  it("成功回應讀 headers，原樣回傳", async () => {
    const res = { data: [1], headers: hdr("12") };
    const { tracker, octokit } = wrap(async () => res);
    expect(await octokit.request("GET /x")).toBe(res);
    expect(tracker.current()?.remaining).toBe(12);
  });

  it("304 的錯誤也記下標頭，錯誤原樣丟出", async () => {
    const err = Object.assign(new Error("Not Modified"), { status: 304, response: { headers: hdr("7") } });
    const { tracker, octokit } = wrap(async () => {
      throw err;
    });
    await expect(octokit.request("GET /x")).rejects.toBe(err);
    expect(tracker.current()?.remaining).toBe(7);
  });

  it("403 remaining 0 記成 out；沒有 remaining: 0 的 403 不記成 out", async () => {
    const out = Object.assign(new Error("rate"), { status: 403, response: { headers: hdr("0") } });
    const a = wrap(async () => {
      throw out;
    });
    await expect(a.octokit.request("GET /x")).rejects.toBe(out);
    expect(a.tracker.current()?.state).toBe("out");

    const perm = Object.assign(new Error("forbidden"), { status: 403, response: { headers: hdr("4000") } });
    const b = wrap(async () => {
      throw perm;
    });
    await expect(b.octokit.request("GET /x")).rejects.toBe(perm);
    expect(b.tracker.current()).toBeNull();

    const bare = Object.assign(new Error("forbidden"), { status: 403 });
    const c = wrap(async () => {
      throw bare;
    });
    await expect(c.octokit.request("GET /x")).rejects.toBe(bare);
    expect(c.tracker.current()).toBeNull();
  });

  it("丟的不是物件也原樣丟出", async () => {
    const { octokit } = wrap(async () => {
      throw "boom";
    });
    await expect(octokit.request("GET /x")).rejects.toBe("boom");
  });
});
