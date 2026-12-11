import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createApp } from "../app.ts";
import type { ReadSource } from "../source/types.ts";
import { createEventContext, type EventRequester } from "./context.ts";
import { commitFactoryJson } from "./writer.ts";

const seed = (name: string) => readFileSync(new URL(`../../../seed/factory/${name}`, import.meta.url), "utf8");
const gatesText = seed("gates.json");
const ids = (JSON.parse(gatesText) as { gates: { id: string }[] }).gates.map((g) => g.id);
const allAuto = Object.fromEntries(ids.map((id) => [id, "auto"]));
const FILE = seed("factory-custom.json");
const SHA = "sha-now";
const CONTENTS = "GET /repos/{owner}/{repo}/contents/{path}";
const REPO = "GET /repos/{owner}/{repo}";
const PUT = "PUT /repos/{owner}/{repo}/contents/{path}";

function make(over: { sha?: string; file?: string; fail?: string; noGates?: boolean } = {}) {
  const calls: { route: string; params: Record<string, unknown> }[] = [];
  const octokit: EventRequester = {
    request: async (route, params = {}) => {
      calls.push({ route, params });
      if (route === over.fail) throw Object.assign(new Error("Protected branch update failed"), { status: 409 });
      if (route === REPO) return { data: { default_branch: "main" } };
      if (route === CONTENTS) {
        return { data: { type: "file", sha: over.sha ?? SHA, content: Buffer.from(over.file ?? FILE).toString("base64") } };
      }
      if (route === PUT) return { data: { commit: { html_url: "https://example.test/c" } } };
      throw new Error(`沒有假的 ${route}`);
    },
  };
  const reader = {
    readDefaultBranchFile: async (path: string) => {
      if (over.noGates) throw new Error("Not Found");
      if (path === ".factory/gates.json") return { content: gatesText, sha: "g" };
      return { content: over.file ?? FILE, sha: over.sha ?? SHA };
    },
  } as unknown as ReadSource;
  const ctx = createEventContext({ octokit, owner: "o", repo: "r", reader, account: null });
  const writes = () => calls.filter((c) => c.route.startsWith("PUT ") || c.route.startsWith("POST ") || c.route.startsWith("DELETE "));
  return { ctx, calls, writes };
}

const ok = { cells: allAuto, parallel: 6, sha: SHA };

describe("commitFactoryJson", () => {
  it("成功：只 PUT 一次，路徑是 .factory/factory.json、分支是預設分支、帶舊 sha、沒有開 PR", async () => {
    const t = make();
    const r = await commitFactoryJson(t.ctx, ok);
    expect(r).toEqual({ ok: true, url: "https://example.test/c" });
    const w = t.writes();
    expect(w.map((c) => c.route)).toEqual([PUT]);
    expect(w[0]!.params.path).toBe(".factory/factory.json");
    expect(w[0]!.params.branch).toBe("main");
    expect(w[0]!.params.sha).toBe(SHA);
    const sent = JSON.parse(Buffer.from(w[0]!.params.content as string, "base64").toString("utf8")) as {
      dispatch: { gates: unknown; parallel: number };
    };
    expect(sent.dispatch.gates).toEqual(allAuto);
    expect(sent.dispatch.parallel).toBe(6);
    expect(t.calls.some((c) => c.route.includes("/pulls") || c.route.includes("/git/refs"))).toBe(false);
  });

  it("呼叫的 contents 路徑只有 .factory/factory.json", async () => {
    const t = make();
    await commitFactoryJson(t.ctx, ok);
    const paths = t.calls.filter((c) => c.route === CONTENTS || c.route === PUT).map((c) => c.params.path);
    expect(new Set(paths)).toEqual(new Set([".factory/factory.json"]));
  });

  it("多帶一個路徑欄位也改不了落點", async () => {
    const t = make();
    await commitFactoryJson(t.ctx, { ...ok, path: "README.md", branch: "x" } as typeof ok);
    expect(t.writes()[0]!.params.path).toBe(".factory/factory.json");
    expect(t.writes()[0]!.params.branch).toBe("main");
  });

  it.each([
    ["值不合法", { ...ok, cells: { ...allAuto, review: "maybe" } }],
    ["格名不在 gates.json", { ...ok, cells: { ...allAuto, bogus: "auto" } }],
    ["缺一格", { ...ok, cells: Object.fromEntries(ids.slice(1).map((id) => [id, "auto"])) }],
    ["工人數量 0", { ...ok, parallel: 0 }],
    ["工人數量 33", { ...ok, parallel: 33 }],
    ["工人數量小數", { ...ok, parallel: 2.5 }],
    ["工人數量不是數字", { ...ok, parallel: "3" as unknown as number }],
  ])("%s：不送", async (_n, args) => {
    const t = make();
    const r = await commitFactoryJson(t.ctx, args);
    expect(r.ok).toBe(false);
    expect(t.writes()).toHaveLength(0);
  });

  it("工人數量 1 與 32 可以", async () => {
    for (const parallel of [1, 32]) {
      const t = make();
      expect((await commitFactoryJson(t.ctx, { ...ok, parallel })).ok).toBe(true);
    }
  });

  it("讀不到 gates.json：不送", async () => {
    const t = make({ noGates: true });
    const r = await commitFactoryJson(t.ctx, ok);
    expect(r.ok).toBe(false);
    expect(t.writes()).toHaveLength(0);
  });

  it("sha 變了：回別人先改了，不送", async () => {
    const t = make({ sha: "sha-changed" });
    const r = await commitFactoryJson(t.ctx, ok);
    expect(r).toEqual({ ok: false, error: expect.stringContaining("別人先改了") });
    expect(t.writes()).toHaveLength(0);
  });

  it("原檔無法無損改寫：回原因，不送", async () => {
    const t = make({ file: `{ // c\n "dispatch": {} }` });
    const r = await commitFactoryJson(t.ctx, ok);
    expect(r.ok).toBe(false);
    expect(t.writes()).toHaveLength(0);
  });

  it("GitHub 失敗：回狀態碼與原文", async () => {
    const t = make({ fail: PUT });
    expect(await commitFactoryJson(t.ctx, ok)).toEqual({ ok: false, status: 409, error: "Protected branch update failed" });
  });
});

describe("POST /api/settings", () => {
  function app(hasCredential: boolean) {
    const t = make();
    const a = createApp({
      port: 4871,
      repo: "o/r",
      source: "github",
      hasCredential: () => hasCredential,
      webRoot: "/nonexistent",
      events: t.ctx,
    });
    const post = async (body: unknown) => {
      const res = await a.request("/api/settings", {
        method: "POST",
        body: JSON.stringify(body),
        headers: { Host: "127.0.0.1:4871", Origin: "http://127.0.0.1:4871", "Content-Type": "application/json" },
      });
      return (await res.json()) as { ok: boolean; error?: string };
    };
    return { post, t };
  }

  it("沒有憑證：回沒有憑證，不碰 GitHub", async () => {
    const x = app(false);
    const r = await x.post(ok);
    expect(r.ok).toBe(false);
    expect(r.error).toContain("沒有憑證");
    expect(x.t.calls).toHaveLength(0);
  });

  it("有憑證：存成功", async () => {
    const x = app(true);
    expect((await x.post(ok)).ok).toBe(true);
    expect(x.t.writes()).toHaveLength(1);
  });

  it("缺 sha 或 cells：不送", async () => {
    const x = app(true);
    expect((await x.post({ cells: allAuto, parallel: 3 })).ok).toBe(false);
    expect((await x.post({ sha: SHA, parallel: 3 })).ok).toBe(false);
    expect(x.t.calls).toHaveLength(0);
  });
});
