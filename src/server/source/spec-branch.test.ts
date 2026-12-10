import { describe, expect, it } from "vitest";
import { isSpecBranchName, locateSpecBranch } from "./spec-branch.ts";

type Handler = (route: string, params: Record<string, unknown>) => unknown;

// 假的 request：依路由回資料或丟例外。
function fake(handlers: Record<string, Handler>) {
  const calls: string[] = [];
  const request = async (route: string, params: Record<string, unknown> = {}) => {
    calls.push(route);
    const h = handlers[route];
    if (!h) throw new Error(`沒預期的呼叫：${route}`);
    return { data: h(route, params) };
  };
  return { request, calls };
}

const REPO = "GET /repos/{owner}/{repo}";
const DEFAULT = "GET /repos/{owner}/{repo}/branches/main";
const BRANCH = "GET /repos/{owner}/{repo}/branches/spec/12";
const COMPARE = "GET /repos/{owner}/{repo}/compare/{basehead}";

const notFound = () => {
  throw Object.assign(new Error("Not Found"), { status: 404 });
};

const base = {
  [REPO]: () => ({ default_branch: "main" }),
  [DEFAULT]: () => ({ commit: { sha: "d1" } }),
};

describe("locateSpecBranch", () => {
  it("branches/spec/<n> 回 404 是 absent，帶預設分支名與 sha", async () => {
    const { request } = fake({ ...base, [BRANCH]: notFound });
    expect(await locateSpecBranch(request, 12)).toEqual({ kind: "absent", defaultBranch: "main", defaultSha: "d1" });
  });

  it("ahead_by 是 0 是 merged，帶兩邊 sha", async () => {
    const { request } = fake({
      ...base,
      [BRANCH]: () => ({ commit: { sha: "b1" } }),
      [COMPARE]: (_r, p) => {
        expect(p.basehead).toBe("main...spec/12");
        return { ahead_by: 0 };
      },
    });
    expect(await locateSpecBranch(request, 12)).toEqual({
      kind: "merged",
      defaultBranch: "main",
      defaultSha: "d1",
      sha: "b1",
    });
  });

  it("ahead_by 大於 0 是 unmerged", async () => {
    const { request } = fake({
      ...base,
      [BRANCH]: () => ({ commit: { sha: "b1" } }),
      [COMPARE]: () => ({ ahead_by: 3 }),
    });
    expect(await locateSpecBranch(request, 12)).toEqual({
      kind: "unmerged",
      defaultBranch: "main",
      defaultSha: "d1",
      sha: "b1",
    });
  });

  it("branches 回 404 以外的錯誤時丟出去，不吞", async () => {
    for (const status of [403, 500]) {
      const { request } = fake({
        ...base,
        [BRANCH]: () => {
          throw Object.assign(new Error("boom"), { status });
        },
      });
      await expect(locateSpecBranch(request, 12)).rejects.toThrow("boom");
    }
  });

  it("compare 失敗也丟出去", async () => {
    const { request } = fake({
      ...base,
      [BRANCH]: () => ({ commit: { sha: "b1" } }),
      [COMPARE]: () => {
        throw new Error("compare 壞了");
      },
    });
    await expect(locateSpecBranch(request, 12)).rejects.toThrow("compare 壞了");
  });
});

describe("isSpecBranchName", () => {
  it("spec/<數字> 回編號", () => {
    expect(isSpecBranchName("spec/12")).toBe(12);
  });
  it("其他回 null", () => {
    expect(isSpecBranchName("spec/x")).toBeNull();
    expect(isSpecBranchName("spec/12/a")).toBeNull();
    expect(isSpecBranchName("xspec/12")).toBeNull();
    expect(isSpecBranchName("spec/")).toBeNull();
  });
});
