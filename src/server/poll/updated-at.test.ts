import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { POLL_INTERVAL_MS } from "../../shared/poll.ts";
import { createGithubSource, type OctokitLike } from "../source/github.ts";
import { createSeedSource } from "../source/seed.ts";

const ROOT = resolve(import.meta.dirname, "..", "..", "..");

function fakeOctokit(handlers: Record<string, (p: Record<string, unknown>) => unknown>): OctokitLike {
  return {
    request: async (route, params = {}) => {
      const h = handlers[route];
      if (!h) throw Object.assign(new Error(`沒有假的 ${route}`), { status: 404 });
      return { data: h(params) };
    },
  };
}

describe("updated_at（A 輪詢讀取 1.1）", () => {
  it("輪詢間隔是 30 秒", () => {
    expect(POLL_INTERVAL_MS).toBe(30000);
  });

  it("GitHub 來源的任務帶 updated_at", async () => {
    const octokit = fakeOctokit({
      "GET /repos/{owner}/{repo}/issues": () => [
        { number: 1, title: "t", body: "", state: "open", labels: [], created_at: "a", updated_at: "u1" },
      ],
    });
    const tasks = await createGithubSource({ octokit, owner: "o", repo: "r" }).listTasks();
    expect(tasks[0]?.updated_at).toBe("u1");
  });

  it("GitHub 來源的 PR 帶 updated_at", async () => {
    const octokit = fakeOctokit({
      "GET /repos/{owner}/{repo}/pulls": () => [
        { number: 5, title: "p", body: "", state: "open", updated_at: "pu", head: { sha: "s", ref: "b" } },
      ],
      "GET /repos/{owner}/{repo}/pulls/{pull_number}/reviews": () => [],
      "GET /repos/{owner}/{repo}/issues/{issue_number}/comments": () => [],
      "GET /repos/{owner}/{repo}/commits/{ref}/check-runs": () => ({ check_runs: [] }),
      "GET /repos/{owner}/{repo}/commits/{ref}/status": () => ({ statuses: [] }),
    });
    const pulls = await createGithubSource({ octokit, owner: "o", repo: "r" }).listPulls();
    expect(pulls[0]?.updated_at).toBe("pu");
  });

  it("seed 來源的任務每一筆都有 updated_at，沒寫就用 created_at", async () => {
    const tasks = await createSeedSource(join(ROOT, "seed")).listTasks();
    expect(tasks.length).toBeGreaterThan(0);
    for (const t of tasks) expect(t.updated_at).toBe(t.created_at);
  });
});
