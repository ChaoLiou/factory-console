import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { IssueRef, PullInfo, ReadSource } from "../source/types.ts";
import { createEventContext, type EventRequester } from "./context.ts";
import * as writer from "./writer.ts";

type Handler = (params: Record<string, unknown>) => unknown;

function fake(handlers: Record<string, Handler>) {
  const calls: { route: string; params: Record<string, unknown> }[] = [];
  const octokit: EventRequester = {
    request: async (route, params = {}) => {
      calls.push({ route, params });
      const h = handlers[route];
      if (!h) throw Object.assign(new Error(`沒有假的 ${route}`), { status: 404 });
      return { data: h(params) };
    },
  };
  const writes = () => calls.filter((c) => !c.route.startsWith("GET "));
  return { octokit, calls, writes };
}

const ACCOUNT = "owner-acct";
const HEAD = "abcdef1234567890";

function pull(over: Partial<PullInfo> = {}): PullInfo {
  return {
    number: 5,
    title: "t",
    body: "",
    branch: "task/10",
    state: "open",
    head_sha: HEAD,
    ci: "success",
    reviews: [],
    comments: [{ body: "## 證據 — abcdef1\n\n錄影", at: "2026-01-01T00:00:00Z", actor: ACCOUNT }],
    ...over,
  };
}

// 預設有一筆對得上 pull() 的任務（分支 task/10），審查做過了。
function taskOf(labels: string[]): IssueRef {
  return { number: 10, title: "t", body: "", state: "open", labels, created_at: "2026-01-01T00:00:00Z" };
}

function reader(p: PullInfo | undefined, tasks: IssueRef[] = [taskOf(["fac-review-clean", "fac-kind-feature"])]): ReadSource {
  return { getPull: async () => p, listTasks: async () => tasks } as unknown as ReadSource;
}

function ctxOf(octokit: EventRequester, p: PullInfo | null = pull(), tasks?: IssueRef[]) {
  return createEventContext({ octokit, owner: "o", repo: "r", reader: reader(p ?? undefined, tasks), account: ACCOUNT });
}

const issueLabels = (names: string[]) => () => ({ labels: names.map((name) => ({ name })) });

const STALE = "畫面上的狀態已經舊了，請重新整理";

describe("writer 的介面", () => {
  it("匯出正好七個函式", () => {
    expect(Object.keys(writer).sort()).toEqual(
      ["commitFile", "createTask", "mergePull", "postComment", "submitReview", "swapKindLabel", "swapStatusLabel"].sort(),
    );
    for (const fn of Object.values(writer)) expect(typeof fn).toBe("function");
  });

  it("writer.ts 與 labels.ts 的原始碼沒有 repo 參數、沒有匯入憑證", () => {
    for (const f of ["writer.ts", "labels.ts"]) {
      const src = readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
      expect(src).not.toMatch(/credential/);
      expect(src).not.toMatch(/\b(owner|repo)\s*[:,)]/);
    }
  });
});

describe("每一種事件都送往設定的 repo", () => {
  it("七個事件的 owner/repo 都是設定的那一個", async () => {
    const f = fake({
      "POST /repos/{owner}/{repo}/issues": () => ({ html_url: "u1" }),
      "GET /repos/{owner}/{repo}/issues/{issue_number}": issueLabels(["fac-triage", "fac-kind-bug"]),
      "POST /repos/{owner}/{repo}/issues/{issue_number}/labels": () => [],
      "DELETE /repos/{owner}/{repo}/issues/{issue_number}/labels/{name}": () => [],
      "POST /repos/{owner}/{repo}/issues/{issue_number}/comments": () => ({ html_url: "u2" }),
      "GET /repos/{owner}/{repo}": () => ({ default_branch: "main" }),
      "GET /repos/{owner}/{repo}/contents/{path}": () => ({ sha: "s1" }),
      "PUT /repos/{owner}/{repo}/contents/{path}": () => ({ commit: { html_url: "u3" } }),
      "POST /repos/{owner}/{repo}/pulls/{pull_number}/reviews": () => ({ html_url: "u4" }),
      "PUT /repos/{owner}/{repo}/pulls/{pull_number}/merge": () => ({ merged: true }),
    });
    const ctx = ctxOf(f.octokit);
    const results = [
      await writer.createTask(ctx, { title: "a", body: "b" }),
      await writer.swapStatusLabel(ctx, { issue: 1, seen: ["fac-triage"], add: "fac-ready", remove: "fac-triage" }),
      await writer.swapKindLabel(ctx, { issue: 1, seen: ["fac-kind-bug"], add: "fac-kind-copy", remove: "fac-kind-bug" }),
      await writer.postComment(ctx, { issue: 1, body: "x" }),
      await writer.commitFile(ctx, { path: "specs/a/design.md", content: "c", sha: "s1", message: "m" }),
      await writer.submitReview(ctx, { pull: 5, body: "x" }),
      await writer.mergePull(ctx, { pull: 5, headSha: HEAD }),
    ];
    for (const r of results) expect(r.ok).toBe(true);
    expect(f.writes().length).toBeGreaterThanOrEqual(7);
    for (const c of f.calls) expect(c.params).toMatchObject({ owner: "o", repo: "r" });
  });

  it("呼叫端想帶別的 owner/repo 也蓋不掉", async () => {
    const f = fake({ "POST /repos/{owner}/{repo}/issues": () => ({}) });
    const ctx = ctxOf(f.octokit);
    await ctx.request("POST /repos/{owner}/{repo}/issues", { owner: "evil", repo: "x", title: "t" });
    expect(f.calls[0]?.params).toMatchObject({ owner: "o", repo: "r" });
  });
});

describe("開任務", () => {
  it("不帶任何標籤", async () => {
    const f = fake({ "POST /repos/{owner}/{repo}/issues": () => ({ html_url: "u" }) });
    const r = await writer.createTask(ctxOf(f.octokit), { title: "a", body: "b" });
    expect(r).toEqual({ ok: true, url: "u" });
    expect(f.calls[0]?.params).not.toHaveProperty("labels");
    expect(f.calls[0]?.params).toMatchObject({ title: "a", body: "b" });
  });
});

describe("換標籤", () => {
  const LABELS = "POST /repos/{owner}/{repo}/issues/{issue_number}/labels";
  const UNLABEL = "DELETE /repos/{owner}/{repo}/issues/{issue_number}/labels/{name}";
  const ISSUE = "GET /repos/{owner}/{repo}/issues/{issue_number}";
  const args = { issue: 3, seen: ["fac-triage"], add: "fac-ready", remove: "fac-triage" };

  it("先貼新、再撕舊", async () => {
    const f = fake({ [ISSUE]: issueLabels(["fac-triage"]), [LABELS]: () => [], [UNLABEL]: () => [] });
    const r = await writer.swapStatusLabel(ctxOf(f.octokit), args);
    expect(r.ok).toBe(true);
    expect(f.writes().map((c) => c.route)).toEqual([LABELS, UNLABEL]);
    expect(f.writes()[0]?.params).toMatchObject({ issue_number: 3, labels: ["fac-ready"] });
    expect(f.writes()[1]?.params).toMatchObject({ issue_number: 3, name: "fac-triage" });
  });

  it("第一步失敗：什麼都沒變，原文與狀態碼照回", async () => {
    const f = fake({
      [ISSUE]: issueLabels(["fac-triage"]),
      [LABELS]: () => {
        throw Object.assign(new Error("Validation Failed 原文"), { status: 422 });
      },
    });
    const r = await writer.swapStatusLabel(ctxOf(f.octokit), args);
    expect(r).toEqual({ ok: false, status: 422, error: "Validation Failed 原文" });
    expect(f.writes().map((c) => c.route)).toEqual([LABELS]);
  });

  it("第二步失敗：寫明任務現在帶兩個狀態標籤，派工會停下來", async () => {
    const f = fake({
      [ISSUE]: issueLabels(["fac-triage"]),
      [LABELS]: () => [],
      [UNLABEL]: () => {
        throw Object.assign(new Error("Server Error 原文"), { status: 500 });
      },
    });
    const r = await writer.swapStatusLabel(ctxOf(f.octokit), args);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.status).toBe(500);
    expect(r.error).toContain("任務現在帶兩個狀態標籤，派工會停下來");
    expect(r.error).toContain("Server Error 原文");
  });

  it("畫面帶的狀態標籤跟 GitHub 上的不同：寫入次數是 0", async () => {
    const f = fake({ [ISSUE]: issueLabels(["fac-ready"]), [LABELS]: () => [], [UNLABEL]: () => [] });
    const r = await writer.swapStatusLabel(ctxOf(f.octokit), args);
    expect(r).toEqual({ ok: false, error: STALE });
    expect(f.writes().length).toBe(0);
  });

  it("類型標籤的不同也不送；類型標籤不影響狀態比對", async () => {
    const f = fake({ [ISSUE]: issueLabels(["fac-triage", "fac-kind-bug"]), [LABELS]: () => [], [UNLABEL]: () => [] });
    expect((await writer.swapStatusLabel(ctxOf(f.octokit), args)).ok).toBe(true);
    const g = fake({ [ISSUE]: issueLabels(["fac-kind-chore"]), [LABELS]: () => [], [UNLABEL]: () => [] });
    const r = await writer.swapKindLabel(ctxOf(g.octokit), {
      issue: 3,
      seen: ["fac-kind-bug"],
      add: "fac-kind-copy",
      remove: "fac-kind-bug",
    });
    expect(r.ok).toBe(false);
    expect(g.writes().length).toBe(0);
  });

  it("標籤不在那一族就不送", async () => {
    const f = fake({ [ISSUE]: issueLabels(["fac-triage"]), [LABELS]: () => [], [UNLABEL]: () => [] });
    expect((await writer.swapStatusLabel(ctxOf(f.octokit), { ...args, add: "fac-kind-bug" })).ok).toBe(false);
    expect((await writer.swapStatusLabel(ctxOf(f.octokit), { ...args, add: "random" })).ok).toBe(false);
    expect((await writer.swapKindLabel(ctxOf(f.octokit), { issue: 3, seen: [], add: "fac-ready", remove: null })).ok).toBe(false);
    expect(f.writes().length).toBe(0);
  });

  it("要撕的標籤不在畫面看到的那些裡面就不送", async () => {
    const f = fake({ [ISSUE]: issueLabels(["fac-triage"]), [LABELS]: () => [], [UNLABEL]: () => [] });
    const r = await writer.swapStatusLabel(ctxOf(f.octokit), { ...args, remove: "fac-ready" });
    expect(r.ok).toBe(false);
    expect(f.writes().length).toBe(0);
  });

  it("重讀失敗也不送，原文照回", async () => {
    const f = fake({
      [ISSUE]: () => {
        throw Object.assign(new Error("boom"), { status: 502 });
      },
    });
    const r = await writer.swapStatusLabel(ctxOf(f.octokit), args);
    expect(r).toEqual({ ok: false, status: 502, error: "boom" });
    expect(f.writes().length).toBe(0);
  });
});

describe("留言", () => {
  it("建一則 issue comment", async () => {
    const f = fake({ "POST /repos/{owner}/{repo}/issues/{issue_number}/comments": () => ({ html_url: "u" }) });
    const r = await writer.postComment(ctxOf(f.octokit), { issue: 4, body: "hi" });
    expect(r).toEqual({ ok: true, url: "u" });
    expect(f.calls[0]?.params).toMatchObject({ issue_number: 4, body: "hi" });
  });
});

describe("commit 一個檔案", () => {
  const REPO = "GET /repos/{owner}/{repo}";
  const GET = "GET /repos/{owner}/{repo}/contents/{path}";
  const PUT = "PUT /repos/{owner}/{repo}/contents/{path}";
  const ok = () => ({
    [REPO]: () => ({ default_branch: "trunk" }),
    [GET]: () => ({ sha: "s1" }),
    [PUT]: () => ({ commit: { html_url: "u" } }),
  });
  const D = "specs/a/design.md";
  it("帶 sha 送出，內容是 base64，並明確指定預設分支", async () => {
    const f = fake(ok());
    const r = await writer.commitFile(ctxOf(f.octokit), { path: D, content: "你好", sha: "s1", message: "m" });
    expect(r).toEqual({ ok: true, url: "u" });
    expect(f.writes()[0]?.params).toMatchObject({
      path: D,
      sha: "s1",
      message: "m",
      branch: "trunk",
      content: Buffer.from("你好").toString("base64"),
    });
    expect(f.calls.find((c) => c.route === GET)?.params).toMatchObject({ ref: "trunk" });
  });
  it.each(["spec.json", "requirements.md", "design.md", "tasks.md"])("合法路徑 %s 過", async (name) => {
    const f = fake(ok());
    const r = await writer.commitFile(ctxOf(f.octokit), {
      path: `specs/a.b_c-1/${name}`,
      content: "c",
      sha: "s1",
      message: "m",
    });
    expect(r.ok).toBe(true);
  });
  it.each([
    ".factory/x",
    ".claude/skills/fac-x/SKILL.md",
    "SPEC.md",
    "specs/../SPEC.md",
    "specs/a/b/spec.json",
    "specs/.x/spec.json",
    "specs/a/other.md",
    "specs/-a/spec.json",
    "specs//spec.json",
    "p",
  ])("不合規則的路徑 %s：拒絕，不打 GitHub", async (path) => {
    const f = fake(ok());
    const r = await writer.commitFile(ctxOf(f.octokit), { path, content: "c", sha: "s1", message: "m" });
    expect(r.ok).toBe(false);
    expect((r as { error: string }).error).toMatch(/路徑/);
    expect(f.calls.length).toBe(0);
  });
  it("sha 跟現在的不同：不送", async () => {
    const f = fake({ ...ok(), [GET]: () => ({ sha: "new" }) });
    const r = await writer.commitFile(ctxOf(f.octokit), { path: D, content: "c", sha: "old", message: "m" });
    expect(r).toEqual({ ok: false, error: STALE });
    expect(f.writes().length).toBe(0);
  });
  it("寫入失敗：原文與狀態碼照回", async () => {
    const f = fake({
      ...ok(),
      [PUT]: () => {
        throw Object.assign(new Error("conflict 原文"), { status: 409 });
      },
    });
    expect(await writer.commitFile(ctxOf(f.octokit), { path: D, content: "c", sha: "s1", message: "m" })).toEqual({
      ok: false,
      status: 409,
      error: "conflict 原文",
    });
  });
});

describe("送 PR review", () => {
  it("event 固定是 COMMENT", async () => {
    const f = fake({ "POST /repos/{owner}/{repo}/pulls/{pull_number}/reviews": () => ({ html_url: "u" }) });
    const r = await writer.submitReview(ctxOf(f.octokit), { pull: 5, body: "x" });
    expect(r.ok).toBe(true);
    expect(f.calls[0]?.params).toMatchObject({ pull_number: 5, event: "COMMENT", body: "x" });
  });
  it("就算呼叫端偷塞 event 也沒有用", async () => {
    const f = fake({ "POST /repos/{owner}/{repo}/pulls/{pull_number}/reviews": () => ({}) });
    await writer.submitReview(ctxOf(f.octokit), { pull: 5, body: "x", event: "APPROVE" } as never);
    expect(f.calls[0]?.params.event).toBe("COMMENT");
  });
  it("原始碼裡找不到別種 event", () => {
    const src = readFileSync(new URL("./writer.ts", import.meta.url), "utf8");
    expect(src).not.toMatch(/APPROVE|REQUEST_CHANGES/);
  });
});

describe("合併", () => {
  const MERGE = "PUT /repos/{owner}/{repo}/pulls/{pull_number}/merge";
  it("重讀、證據算數、帶 head sha merge", async () => {
    const f = fake({ [MERGE]: () => ({ merged: true }) });
    const r = await writer.mergePull(ctxOf(f.octokit), { pull: 5, headSha: HEAD });
    expect(r.ok).toBe(true);
    expect(f.calls[0]?.params).toMatchObject({ pull_number: 5, sha: HEAD });
  });
  it("證據不算數（commit 過期）：merge 沒被呼叫", async () => {
    const f = fake({ [MERGE]: () => ({}) });
    const old = pull({ head_sha: "1111111222222" });
    const r = await writer.mergePull(ctxOf(f.octokit, old), { pull: 5, headSha: "1111111222222" });
    expect(r).toEqual({ ok: false, error: "這個 PR 現在沒有算數的證據" });
    expect(f.calls.length).toBe(0);
  });
  it("沒有證據：不送", async () => {
    const f = fake({ [MERGE]: () => ({}) });
    const r = await writer.mergePull(ctxOf(f.octokit, pull({ comments: [] })), { pull: 5, headSha: HEAD });
    expect(r).toEqual({ ok: false, error: "這個 PR 現在沒有算數的證據" });
    expect(f.calls.length).toBe(0);
  });
  it("別人冒充的證據不算數", async () => {
    const f = fake({ [MERGE]: () => ({}) });
    const p = pull({ comments: [{ body: "## 證據 — abcdef1", at: "2026-01-01T00:00:00Z", actor: "stranger" }] });
    expect((await writer.mergePull(ctxOf(f.octokit, p), { pull: 5, headSha: HEAD })).ok).toBe(false);
    expect(f.calls.length).toBe(0);
  });
  it("head sha 跟畫面的不同：不送", async () => {
    const f = fake({ [MERGE]: () => ({}) });
    const r = await writer.mergePull(ctxOf(f.octokit), { pull: 5, headSha: "deadbeef" });
    expect(r).toEqual({ ok: false, error: STALE });
    expect(f.calls.length).toBe(0);
  });
  it("PR 不存在：不送", async () => {
    const f = fake({ [MERGE]: () => ({}) });
    const r = await writer.mergePull(ctxOf(f.octokit, null), { pull: 5, headSha: HEAD });
    expect(r.ok).toBe(false);
    expect(f.calls.length).toBe(0);
  });
  it("GitHub 拒絕（中間又推了新 commit）：原文與狀態碼照回", async () => {
    const f = fake({
      [MERGE]: () => {
        throw Object.assign(new Error("Head branch was modified 原文"), { status: 409 });
      },
    });
    expect(await writer.mergePull(ctxOf(f.octokit), { pull: 5, headSha: HEAD })).toEqual({
      ok: false,
      status: 409,
      error: "Head branch was modified 原文",
    });
  });
  describe("審查與 CI", () => {
    const REFUSED = (error: string) => ({ ok: false, error });
    it("任務還沒審查（fac-in-pr）：拒絕，GitHub 合併呼叫 0 次", async () => {
      const f = fake({ [MERGE]: () => ({}) });
      const r = await writer.mergePull(ctxOf(f.octokit, pull(), [taskOf(["fac-in-pr"])]), { pull: 5, headSha: HEAD });
      expect(r).toEqual(REFUSED("這個 PR 的任務還沒有審查（狀態標籤要是 fac-review-clean 或 fac-review-flagged）"));
      expect(f.calls.length).toBe(0);
    });
    it("找不到對應的任務：拒絕", async () => {
      const f = fake({ [MERGE]: () => ({}) });
      const r = await writer.mergePull(ctxOf(f.octokit, pull(), []), { pull: 5, headSha: HEAD });
      expect(r.ok).toBe(false);
      expect(f.calls.length).toBe(0);
    });
    it("CI 紅：拒絕，GitHub 合併呼叫 0 次", async () => {
      const f = fake({ [MERGE]: () => ({}) });
      const r = await writer.mergePull(ctxOf(f.octokit, pull({ ci: "failure" })), { pull: 5, headSha: HEAD });
      expect(r).toEqual(REFUSED("這個 PR 的 CI 是紅的"));
      expect(f.calls.length).toBe(0);
    });
    it("沒有 CI：允許，回應標出「沒有 CI」", async () => {
      const f = fake({ [MERGE]: () => ({ merged: true }) });
      const r = await writer.mergePull(ctxOf(f.octokit, pull({ ci: "none" })), { pull: 5, headSha: HEAD });
      expect(r).toEqual({ ok: true, note: "沒有 CI" });
      expect(f.calls.length).toBe(1);
    });
    it("fac-review-flagged 也允許", async () => {
      const f = fake({ [MERGE]: () => ({ merged: true }) });
      const r = await writer.mergePull(ctxOf(f.octokit, pull(), [taskOf(["fac-review-flagged"])]), { pull: 5, headSha: HEAD });
      expect(r.ok).toBe(true);
    });
    it("fac-evidence（審查之後的狀態）也允許", async () => {
      const f = fake({ [MERGE]: () => ({ merged: true }) });
      const r = await writer.mergePull(ctxOf(f.octokit, pull(), [taskOf(["fac-evidence"])]), { pull: 5, headSha: HEAD });
      expect(r.ok).toBe(true);
    });
    it("CI 在跑（pending）：不算紅，允許", async () => {
      const f = fake({ [MERGE]: () => ({ merged: true }) });
      const r = await writer.mergePull(ctxOf(f.octokit, pull({ ci: "pending" })), { pull: 5, headSha: HEAD });
      expect(r.ok).toBe(true);
    });
  });
  it("認不出設定帳號時沒有證據算數", async () => {
    const f = fake({ [MERGE]: () => ({}) });
    const ctx = createEventContext({ octokit: f.octokit, owner: "o", repo: "r", reader: reader(pull()), account: null });
    expect((await writer.mergePull(ctx, { pull: 5, headSha: HEAD })).ok).toBe(false);
    expect(f.calls.length).toBe(0);
  });
});
