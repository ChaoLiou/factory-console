import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createGithubSource, type OctokitLike } from "./github.ts";

type Handler = (params: Record<string, unknown>) => unknown;

function fake(handlers: Record<string, Handler>) {
  const calls: { route: string; params: Record<string, unknown> }[] = [];
  const octokit: OctokitLike = {
    request: async (route, params = {}) => {
      calls.push({ route, params });
      const h = handlers[route];
      if (!h) throw Object.assign(new Error(`沒有假的 ${route}`), { status: 404 });
      return { data: h(params) };
    },
  };
  return { octokit, calls };
}

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");

const BASE: Record<string, Handler> = {
  "GET /repos/{owner}/{repo}": () => ({ default_branch: "main" }),
};

describe("github 來源：任務", () => {
  it("開著與關掉的任務都讀，排除 PR", async () => {
    const { octokit, calls } = fake({
      ...BASE,
      "GET /repos/{owner}/{repo}/issues": () => [
        { number: 1, title: "t", body: null, state: "open", labels: [{ name: "fac-ready" }, "x"], created_at: "a" },
        { number: 2, title: "pr", body: "", state: "open", labels: [], created_at: "a", pull_request: {} },
        { number: 3, title: "c", body: "b", state: "closed", labels: [], created_at: "a", closed_at: "z" },
      ],
    });
    const src = createGithubSource({ octokit, owner: "o", repo: "r" });
    const tasks = await src.listTasks();
    expect(tasks.map((t) => t.number)).toEqual([1, 3]);
    expect(tasks[0]).toMatchObject({ body: "", labels: ["fac-ready", "x"], state: "open" });
    expect(tasks[1]).toMatchObject({ state: "closed", closed_at: "z" });
    expect(calls[0]?.params).toMatchObject({ owner: "o", repo: "r", state: "all" });
  });

  it("timeline：標籤、留言、交叉引用、關閉", async () => {
    const { octokit } = fake({
      "GET /repos/{owner}/{repo}/issues/{issue_number}/timeline": () => [
        { event: "labeled", label: { name: "fac-triage" }, created_at: "t1", actor: { login: "u" } },
        { event: "unlabeled", label: { name: "fac-triage" }, created_at: "t2", actor: { login: "u" } },
        { event: "commented", body: "hi", created_at: "t3", user: { login: "v" } },
        { event: "cross-referenced", created_at: "t4", source: { issue: { number: 9, pull_request: {} } } },
        { event: "cross-referenced", created_at: "t4", source: { issue: { number: 10 } } },
        { event: "closed", created_at: "t5", actor: { login: "u" } },
        { event: "subscribed", created_at: "t6" },
      ],
    });
    const src = createGithubSource({ octokit, owner: "o", repo: "r" });
    expect(await src.getTimeline(1)).toEqual([
      { type: "labeled", label: "fac-triage", at: "t1", actor: "u" },
      { type: "unlabeled", label: "fac-triage", at: "t2", actor: "u" },
      { type: "commented", body: "hi", at: "t3", actor: "v" },
      { type: "cross-referenced", pull_number: 9, at: "t4" },
      { type: "closed", at: "t5", actor: "u" },
    ]);
  });
});

// 形狀照 #22 留言實測：沒有關係是 []，404 只在任務不存在時出現。
const REPO_URL = "https://api.github.com/repos/o/r";
const OTHER_URL = "https://api.github.com/repos/o/other";
const ISSUE = "GET /repos/{owner}/{repo}/issues/{issue_number}";
const SUBS = "GET /repos/{owner}/{repo}/issues/{issue_number}/sub_issues";
const BLOCKED = "GET /repos/{owner}/{repo}/issues/{issue_number}/dependencies/blocked_by";
const TIMELINE = "GET /repos/{owner}/{repo}/issues/{issue_number}/timeline";

const relHandlers = (over: Record<string, Handler> = {}): Record<string, Handler> => ({
  [ISSUE]: () => ({ number: 6, body: "blocked by #99\nsub-issue of #98", parent_issue_url: `${REPO_URL}/issues/2` }),
  [SUBS]: () => [{ id: 1, number: 7, state: "open", title: "t", repository_url: REPO_URL }],
  [BLOCKED]: () => [{ id: 2, number: 4, state: "closed", title: "t", repository_url: REPO_URL }],
  [TIMELINE]: () => [],
  ...over,
});

const xref = (number: number, over: Record<string, unknown> = {}) => ({
  event: "cross-referenced",
  created_at: "t",
  source: { issue: { number, repository_url: REPO_URL, ...over } },
});

describe("github 來源：關係（拆分與先後）", () => {
  it("父、子、擋住它的，只取 GitHub 的欄位，不取內文", async () => {
    const { octokit } = fake(relHandlers());
    const src = createGithubSource({ octokit, owner: "o", repo: "r" });
    const r = await src.getRelations(6);
    expect(r).toEqual({ parent: 2, sub_issues: [7], blocked_by: [4], mentioned_by: [] });
    for (const n of [98, 99]) {
      expect(JSON.stringify(r)).not.toContain(String(n));
    }
  });

  it("沒有關係：空陣列，父任務是沒有", async () => {
    const { octokit } = fake(
      relHandlers({ [ISSUE]: () => ({ number: 4, body: "" }), [SUBS]: () => [], [BLOCKED]: () => [] }),
    );
    const src = createGithubSource({ octokit, owner: "o", repo: "r" });
    expect(await src.getRelations(4)).toEqual({ sub_issues: [], blocked_by: [], mentioned_by: [] });
  });

  it("別的 repo 的父任務、子任務、擋住者丟掉", async () => {
    const { octokit } = fake(
      relHandlers({
        [ISSUE]: () => ({ number: 6, parent_issue_url: `${OTHER_URL}/issues/2` }),
        [SUBS]: () => [{ number: 7, repository_url: OTHER_URL }],
        [BLOCKED]: () => [{ number: 4, repository_url: OTHER_URL }],
      }),
    );
    const src = createGithubSource({ octokit, owner: "o", repo: "r" });
    expect(await src.getRelations(6)).toEqual({ sub_issues: [], blocked_by: [], mentioned_by: [] });
  });

  it("全程只有 GET", async () => {
    const { octokit, calls } = fake(relHandlers());
    const src = createGithubSource({ octokit, owner: "o", repo: "r" });
    await src.getRelations(6);
    expect(calls.length).toBeGreaterThanOrEqual(4);
    expect(calls.filter((c) => !c.route.startsWith("GET "))).toEqual([]);
  });

  it("子任務與擋住它的要分頁", async () => {
    const page = (start: number, n: number) =>
      Array.from({ length: n }, (_, i) => ({ number: start + i, repository_url: REPO_URL }));
    const { octokit } = fake(
      relHandlers({
        [SUBS]: (p) => (p.page === 1 ? page(1000, 100) : page(2000, 3)),
        [BLOCKED]: (p) => (p.page === 1 ? page(3000, 100) : page(4000, 2)),
      }),
    );
    const src = createGithubSource({ octokit, owner: "o", repo: "r" });
    const r = await src.getRelations(6);
    expect(r.sub_issues.length).toBe(103);
    expect(r.blocked_by.length).toBe(102);
  });

  it("第三次呼叫丟錯，整筆丟例外，不回一半", async () => {
    let n = 0;
    const calls: string[] = [];
    const octokit: OctokitLike = {
      request: async (route, params = {}) => {
        calls.push(route);
        n++;
        if (n === 3) throw Object.assign(new Error("boom"), { status: 500 });
        return { data: relHandlers()[route]!(params) };
      },
    };
    const src = createGithubSource({ octokit, owner: "o", repo: "r" });
    await expect(src.getRelations(6)).rejects.toThrow("boom");
  });

  it("任務不存在（404）也丟例外，不當成沒有", async () => {
    const { octokit } = fake({});
    const src = createGithubSource({ octokit, owner: "o", repo: "r" });
    await expect(src.getRelations(99999)).rejects.toThrow();
  });
});

describe("github 來源：關係（提到它的）", () => {
  const withTimeline = (events: unknown[]) =>
    createGithubSource({ octokit: fake(relHandlers({ [TIMELINE]: () => events })).octokit, owner: "o", repo: "r" });

  it("來源是任務就算", async () => {
    const r = await withTimeline([xref(20), xref(10)]).getRelations(6);
    expect(r.mentioned_by).toEqual([10, 20]);
  });

  it("來源是 PR 不算", async () => {
    const r = await withTimeline([xref(20, { pull_request: {} })]).getRelations(6);
    expect(r.mentioned_by).toEqual([]);
  });

  it("來源在別的 repo 不算", async () => {
    const r = await withTimeline([xref(20, { repository_url: OTHER_URL })]).getRelations(6);
    expect(r.mentioned_by).toEqual([]);
  });

  it("自己提自己不算", async () => {
    const r = await withTimeline([xref(6)]).getRelations(6);
    expect(r.mentioned_by).toEqual([]);
  });

  it("同一個來源提到多次只算一次", async () => {
    const r = await withTimeline([xref(20), xref(20)]).getRelations(6);
    expect(r.mentioned_by).toEqual([20]);
  });

  it("getTimeline 沒有因此改變：來源是任務的 cross-reference 照樣不進 timeline", async () => {
    const src = withTimeline([xref(20)]);
    expect(await src.getTimeline(6)).toEqual([]);
  });
});

describe("github 來源：PR", () => {
  const pull = {
    number: 7,
    title: "p",
    body: null,
    state: "open",
    merged_at: null,
    head: { ref: "task/6", sha: "abcdef1234" },
  };
  const handlers: Record<string, Handler> = {
    ...BASE,
    "GET /repos/{owner}/{repo}/pulls": () => [pull],
    "GET /repos/{owner}/{repo}/pulls/{pull_number}": () => pull,
    "GET /repos/{owner}/{repo}/pulls/{pull_number}/reviews": () => [
      { state: "COMMENTED", body: "b", submitted_at: "t", user: { login: "u" } },
    ],
    "GET /repos/{owner}/{repo}/issues/{issue_number}/comments": () => [
      { body: "## 證據 — abcdef1", created_at: "t", user: { login: "u" } },
    ],
    "GET /repos/{owner}/{repo}/commits/{ref}/check-runs": () => ({
      check_runs: [{ status: "completed", conclusion: "success" }],
    }),
    "GET /repos/{owner}/{repo}/commits/{ref}/status": () => ({ state: "pending", statuses: [] }),
  };

  it("PR 帶 review、留言、head、CI", async () => {
    const { octokit } = fake(handlers);
    const src = createGithubSource({ octokit, owner: "o", repo: "r" });
    const p = await src.getPull(7);
    expect(p).toMatchObject({
      number: 7,
      branch: "task/6",
      state: "open",
      head_sha: "abcdef1234",
      ci: "success",
      body: "",
    });
    expect(p?.reviews[0]).toMatchObject({ state: "COMMENTED", actor: "u" });
    expect(p?.comments[0]?.body).toBe("## 證據 — abcdef1");
  });

  it("listPulls 的 onProgress：先 (0, 總數)，每讀完一個 PR 一次，最後是 (總數, 總數)", async () => {
    const { octokit } = fake({
      ...handlers,
      "GET /repos/{owner}/{repo}/pulls": () => [pull, { ...pull, number: 8 }],
    });
    const src = createGithubSource({ octokit, owner: "o", repo: "r" });
    const seen: [number, number][] = [];
    const pulls = await src.listPulls((d, t) => seen.push([d, t]));
    expect(pulls).toHaveLength(2);
    expect(seen).toEqual([[0, 2], [1, 2], [2, 2]]);
  });

  it("listPulls 0 筆：只收到 (0, 0)；不傳 onProgress 照常", async () => {
    const { octokit } = fake({ ...handlers, "GET /repos/{owner}/{repo}/pulls": () => [] });
    const src = createGithubSource({ octokit, owner: "o", repo: "r" });
    const seen: [number, number][] = [];
    expect(await src.listPulls((d, t) => seen.push([d, t]))).toEqual([]);
    expect(seen).toEqual([[0, 0]]);
    expect(await src.listPulls()).toEqual([]);
  });

  it("merged_at 有值就是 merged；check-runs 有失敗就是 failure", async () => {
    const { octokit } = fake({
      ...handlers,
      "GET /repos/{owner}/{repo}/pulls/{pull_number}": () => ({ ...pull, state: "closed", merged_at: "z" }),
      "GET /repos/{owner}/{repo}/commits/{ref}/check-runs": () => ({
        check_runs: [{ status: "completed", conclusion: "failure" }],
      }),
    });
    const src = createGithubSource({ octokit, owner: "o", repo: "r" });
    const p = await src.getPull(7);
    expect(p?.state).toBe("merged");
    expect(p?.ci).toBe("failure");
  });

  it("沒有這個 PR（404）回 undefined", async () => {
    const { octokit } = fake({ ...handlers, "GET /repos/{owner}/{repo}/pulls/{pull_number}": () => { throw Object.assign(new Error("x"), { status: 404 }); } });
    const src = createGithubSource({ octokit, owner: "o", repo: "r" });
    expect(await src.getPull(99)).toBeUndefined();
  });

  it("diff 用 diff 媒體型別要", async () => {
    const { octokit, calls } = fake({
      "GET /repos/{owner}/{repo}/pulls/{pull_number}": () => "diff --git a b",
    });
    const src = createGithubSource({ octokit, owner: "o", repo: "r" });
    expect(await src.getDiff(7)).toBe("diff --git a b");
    expect(JSON.stringify(calls[0]?.params)).toContain("application/vnd.github.diff");
  });
});

describe("github 來源：specs 與證據", () => {
  it("specs 從預設分支讀，帶 ref 與 sha", async () => {
    const { octokit, calls } = fake({
      ...BASE,
      "GET /repos/{owner}/{repo}/contents/{path}": (p) => {
        if (p.path === "specs") return [{ type: "dir", path: "specs/console", name: "console" }];
        if (p.path === "specs/console")
          return [{ type: "file", path: "specs/console/design.md", name: "design.md", sha: "s1" }];
        return { type: "file", path: p.path, sha: "s1", content: b64("內容"), encoding: "base64" };
      },
    });
    const src = createGithubSource({ octokit, owner: "o", repo: "r" });
    expect(await src.listSpecFiles()).toEqual([{ path: "specs/console/design.md", content: "內容", sha: "s1" }]);
    const refs = calls.filter((c) => c.route.includes("contents")).map((c) => c.params.ref);
    expect(refs.every((r) => r === "main")).toBe(true);
  });

  it("specs 目錄不存在回空陣列", async () => {
    const { octokit } = fake({ ...BASE });
    const src = createGithubSource({ octokit, owner: "o", repo: "r" });
    expect(await src.listSpecFiles()).toEqual([]);
  });

  it("onProgress：先 (0, 總數)，每讀完一份檔案一次，最後是 (總數, 總數)", async () => {
    const { octokit } = fake({
      ...BASE,
      "GET /repos/{owner}/{repo}/contents/{path}": (p) => {
        if (p.path === "specs") return [{ type: "dir", path: "specs/c", name: "c" }, { type: "file", path: "specs/x.md", sha: "s0" }];
        if (p.path === "specs/c")
          return [
            { type: "file", path: "specs/c/a.md", sha: "s1" },
            { type: "file", path: "specs/c/b.md", sha: "s2" },
          ];
        return { content: b64("內容") };
      },
    });
    const src = createGithubSource({ octokit, owner: "o", repo: "r" });
    const seen: [number, number][] = [];
    const files = await src.listSpecFiles((d, t) => seen.push([d, t]));
    expect(files.map((f) => f.path)).toEqual(["specs/c/a.md", "specs/c/b.md", "specs/x.md"]);
    expect(seen).toEqual([[0, 3], [1, 3], [2, 3], [3, 3]]);
  });

  it("onProgress：0 份檔案只收到 (0, 0)", async () => {
    const { octokit } = fake({ ...BASE });
    const src = createGithubSource({ octokit, owner: "o", repo: "r" });
    const seen: [number, number][] = [];
    await src.listSpecFiles((d, t) => seen.push([d, t]));
    expect(seen).toEqual([[0, 0]]);
  });

  it("證據從 PR head commit 讀", async () => {
    const { octokit, calls } = fake({
      ...BASE,
      "GET /repos/{owner}/{repo}/pulls/{pull_number}": () => ({ number: 7, head: { ref: "b", sha: "HEAD1" }, state: "open" }),
      "GET /repos/{owner}/{repo}/contents/{path}": () => [
        { type: "file", name: "a.png", path: ".factory/evidence/pr-7/a.png", size: 3, sha: "B1" },
      ],
      "GET /repos/{owner}/{repo}/git/blobs/{file_sha}": () => ({
        content: Buffer.from([1, 2, 3]).toString("base64"),
        encoding: "base64",
      }),
    });
    const src = createGithubSource({ octokit, owner: "o", repo: "r" });
    expect(await src.listEvidence(7)).toEqual([{ name: "a.png", size: 3 }]);
    const blob = await src.readEvidence(7, "a.png");
    expect([...(blob?.data ?? [])]).toEqual([1, 2, 3]);
    const refs = calls.filter((c) => c.route.includes("contents")).map((c) => c.params.ref);
    expect(refs.every((r) => r === "HEAD1")).toBe(true);
    expect(await src.readEvidence(7, "../x.png")).toBeUndefined();
    expect(await src.readEvidence(7, "nope.png")).toBeUndefined();
  });
});

describe("github 來源：不快取", () => {
  it("同一個請求打兩次，假 Octokit 被呼叫兩次", async () => {
    const { octokit, calls } = fake({
      "GET /repos/{owner}/{repo}/pulls/{pull_number}": () => "diff",
    });
    const src = createGithubSource({ octokit, owner: "o", repo: "r" });
    await src.getDiff(1);
    await src.getDiff(1);
    expect(calls.length).toBe(2);
  });

  it("github.ts 沒有模組層級的 let、var、Map、Set", () => {
    const text = readFileSync(new URL("./github.ts", import.meta.url), "utf8");
    const topLevel = text.split("\n").filter((l) => /^(let|var)\s/.test(l) || /^(export\s+)?const\s.*=\s*new (Map|Set|WeakMap)\b/.test(l));
    expect(topLevel).toEqual([]);
  });

  it("github.ts 不讀筆電的檔案系統", () => {
    const text = readFileSync(new URL("./github.ts", import.meta.url), "utf8");
    expect(text).not.toMatch(/node:fs|readFile|child_process/);
  });
});
