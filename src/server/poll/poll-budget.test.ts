import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createLineContext } from "../main.ts";
import { createGithubSource, type OctokitLike } from "../source/github.ts";
import type { ReadSource } from "../source/types.ts";
import { coldPollBudget, overPollBudget, WARM_POLL_BUDGET, warmPollBudgetWithOpen, type OverBudget } from "./budget.ts";
import { lightRead } from "./light-read.ts";
import { createMemo } from "./memo.ts";

// 測試資料大小。這是穩定的計次基準，不從 seed/ 讀。
const FIXTURE = { issues: 3, pulls: 2, specBlobs: 2 };

const ROOT = join(import.meta.dirname, "..", "..", "..");
const NOW = "2026-01-10T12:00:00Z";
const OLD = "2026-01-01T00:00:00Z"; // 比 NOW 早超過 SETTLE_MS
const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
const nums = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

function fakeOctokit(opts: { openPulls?: boolean } = {}) {
  const calls: string[] = [];
  const issues = nums(FIXTURE.issues).map((n) => ({
    number: n,
    title: `任務 ${n}`,
    body: "",
    state: "open",
    labels: [],
    created_at: OLD,
    updated_at: OLD,
  }));
  const pulls = nums(FIXTURE.pulls).map((n) => ({
    number: 100 + n,
    title: `PR ${n}`,
    body: "",
    state: opts.openPulls ? "open" : "closed",
    merged_at: opts.openPulls ? null : OLD,
    head: { sha: `sha${n}`, ref: `task/${n}` },
    updated_at: OLD,
  }));
  const blobs = nums(FIXTURE.specBlobs).map((n) => ({
    type: "blob",
    path: `specs/f${n}/tasks.md`,
    sha: `blob${n}`,
  }));
  const data: Record<string, unknown> = {
    "GET /repos/{owner}/{repo}": { default_branch: "main" },
    "GET /repos/{owner}/{repo}/git/trees/{tree_sha}": { tree: blobs, truncated: false },
    "GET /repos/{owner}/{repo}/git/blobs/{file_sha}": { content: b64("# 實作任務\n") },
    "GET /repos/{owner}/{repo}/branches": [{ name: "main", commit: { sha: "head" } }],
    "GET /repos/{owner}/{repo}/issues": issues,
    "GET /repos/{owner}/{repo}/issues/{issue_number}/timeline": [],
    "GET /repos/{owner}/{repo}/pulls": pulls,
    "GET /repos/{owner}/{repo}/pulls/{pull_number}/reviews": [],
    "GET /repos/{owner}/{repo}/issues/{issue_number}/comments": [],
    "GET /repos/{owner}/{repo}/commits/{ref}/check-runs": { check_runs: [] },
    "GET /repos/{owner}/{repo}/commits/{ref}/status": { statuses: [] },
  };
  const octokit: OctokitLike = {
    async request(route) {
      calls.push(route);
      if (!(route in data)) throw new Error(`測試沒有預備 ${route}`);
      return { data: data[route] };
    },
  };
  return { octokit, calls };
}

const line = createLineContext({ source: "seed", local_path: ROOT }, ROOT);

async function pollOnce(reader: ReadSource, memo: ReturnType<typeof createMemo>) {
  await lightRead(reader, line, NOW, memo);
}

// 失敗時把打了幾次、預算幾次、每條 route 各幾次寫進訊息。
function expectWithin(calls: string[], budget: number) {
  const over: OverBudget | null = overPollBudget(calls, budget);
  expect(over, over ? `打了 ${over.count} 次，預算 ${over.budget} 次\n${over.paths.join("\n")}` : "").toBeNull();
}

// 每個方法多打一次同樣的 route 的假 ReadSource。
function doubled(inner: ReadSource): ReadSource {
  return new Proxy(inner, {
    get(target, prop, receiver) {
      const v = Reflect.get(target, prop, receiver);
      if (typeof v !== "function") return v;
      return async (...args: unknown[]) => {
        await v.apply(target, args);
        return v.apply(target, args);
      };
    },
  });
}

describe("/api/poll 打 GitHub 的次數預算", () => {
  it("暖：memo 暖了之後每次都在預算內", async () => {
    const { octokit, calls } = fakeOctokit();
    const reader = createGithubSource({ octokit, owner: "o", repo: "r" });
    const memo = createMemo();
    await pollOnce(reader, memo);
    for (let i = 0; i < 3; i++) {
      calls.length = 0;
      await pollOnce(reader, memo);
      expectWithin(calls, WARM_POLL_BUDGET);
    }
  });

  it("暖：開著的 PR 每次重讀，上限隨開著的 PR 數", async () => {
    const { octokit, calls } = fakeOctokit({ openPulls: true });
    const reader = createGithubSource({ octokit, owner: "o", repo: "r" });
    const memo = createMemo();
    await pollOnce(reader, memo);
    calls.length = 0;
    await pollOnce(reader, memo);
    expectWithin(calls, warmPollBudgetWithOpen(FIXTURE.pulls));
  });

  it("冷：新的 memo 第一次讀在冷的上限內", async () => {
    const { octokit, calls } = fakeOctokit();
    const reader = createGithubSource({ octokit, owner: "o", repo: "r" });
    await pollOnce(reader, createMemo());
    expectWithin(calls, coldPollBudget(FIXTURE));
    // 公式與實測要對得上：少算會紅，多算（放寬）也會紅。
    expect(calls.length).toBe(coldPollBudget(FIXTURE));
  });

  it("違規對照：每個方法多打一次的實作會被判超標", async () => {
    const { octokit, calls } = fakeOctokit();
    const reader = doubled(createGithubSource({ octokit, owner: "o", repo: "r" }));
    const memo = createMemo();
    await pollOnce(reader, memo);
    calls.length = 0;
    await pollOnce(reader, memo);
    const over = overPollBudget(calls, WARM_POLL_BUDGET);
    expect(over).not.toBeNull();
    expect(over?.count).toBe(calls.length);
    expect(over?.paths.length).toBeGreaterThan(0);

    const { octokit: o2, calls: c2 } = fakeOctokit();
    await pollOnce(doubled(createGithubSource({ octokit: o2, owner: "o", repo: "r" })), createMemo());
    expect(overPollBudget(c2, coldPollBudget(FIXTURE))).not.toBeNull();
  });

  it("overPollBudget：沒超標回 null，超標列出每條 route", () => {
    expect(overPollBudget(["a", "b"], 2)).toBeNull();
    expect(overPollBudget(["a", "a", "b"], 2)).toEqual({ count: 3, budget: 2, paths: ["a × 2", "b × 1"] });
  });
});
