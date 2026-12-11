import { mkdirSync, mkdtempSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import type { VersionInfo } from "../../shared/model.ts";
import { registerVersionRoutes, resolveCommit, type VersionRouteOptions } from "./version.ts";

const COMMIT = "a".repeat(40);
const AT = "2026-12-10T08:00:00Z";
const SEED_DIR = resolve("seed");

function setup(o: Partial<VersionRouteOptions> = {}) {
  const app = new Hono();
  registerVersionRoutes(app, { source: "github", repo: "o/r", env: {}, cwd: () => "/nonexistent", ...o });
  return app;
}

async function get(app: Hono, qs = ""): Promise<VersionInfo> {
  const res = await app.request(`/api/version${qs}`);
  expect(res.status).toBe(200);
  return (await res.json()) as VersionInfo;
}

describe("GET /api/version（github 模式）", () => {
  it("有 commit：回 commit、merged_at、url", async () => {
    const app = setup({ env: { CONSOLE_COMMIT: COMMIT }, fetchCommitTime: async () => AT });
    expect(await get(app)).toEqual({ commit: COMMIT, merged_at: AT, url: `https://github.com/o/r/commit/${COMMIT}` });
  });

  it("沒有 commit：回 { commit: null }，不打 GitHub", async () => {
    let calls = 0;
    const app = setup({
      fetchCommitTime: async () => {
        calls++;
        return AT;
      },
    });
    expect(await get(app)).toEqual({ commit: null });
    expect(calls).toBe(0);
  });

  it("CONSOLE_COMMIT 不是 40 位十六進位：當作沒有", async () => {
    const app = setup({ env: { CONSOLE_COMMIT: "abc123" }, fetchCommitTime: async () => AT });
    expect(await get(app)).toEqual({ commit: null });
  });

  it("沒有環境變數：取 cwd 實際路徑（過 current 符號連結）的最後一段", async () => {
    const root = mkdtempSync(join(tmpdir(), "ver-"));
    mkdirSync(join(root, "releases", COMMIT), { recursive: true });
    symlinkSync(join(root, "releases", COMMIT), join(root, "current"));
    expect(resolveCommit({}, () => join(root, "current"))).toBe(COMMIT);
    expect(resolveCommit({}, () => join(root, "releases"))).toBeNull();
  });

  it("GitHub 讀不到：回 { commit: null }，不快取，下一次請求會重試", async () => {
    let calls = 0;
    const app = setup({
      env: { CONSOLE_COMMIT: COMMIT },
      fetchCommitTime: async () => {
        calls++;
        if (calls === 1) throw new Error("boom");
        return AT;
      },
    });
    expect(await get(app)).toEqual({ commit: null });
    expect((await get(app)).commit).toBe(COMMIT);
    expect(calls).toBe(2);
    // 成功之後存記憶體，不再打。
    await get(app);
    expect(calls).toBe(2);
  });

  it("GitHub 回的時間讀不懂：當作讀不到，不快取", async () => {
    let calls = 0;
    const app = setup({
      env: { CONSOLE_COMMIT: COMMIT },
      fetchCommitTime: async () => {
        calls++;
        return "not a date";
      },
    });
    expect(await get(app)).toEqual({ commit: null });
    await get(app);
    expect(calls).toBe(2);
  });

  it("沒有注入讀時間的函式：回 { commit: null }", async () => {
    expect(await get(setup({ env: { CONSOLE_COMMIT: COMMIT } }))).toEqual({ commit: null });
  });
});

describe("GET /api/version（seed 模式）", () => {
  function seeded() {
    let calls = 0;
    return {
      calls: () => calls,
      app: setup({
        source: "seed",
        seedDir: SEED_DIR,
        env: { CONSOLE_COMMIT: COMMIT },
        fetchCommitTime: async () => {
          calls++;
          return AT;
        },
      }),
    };
  }

  it("預設回 seed/version.json 的舊版，不打 GitHub", async () => {
    const s = seeded();
    const v = await get(s.app);
    expect(v.commit).toBe("1".repeat(40));
    expect(s.calls()).toBe(0);
  });

  it("?seed-version=none 回 { commit: null }", async () => {
    expect(await get(seeded().app, "?seed-version=none")).toEqual({ commit: null });
  });

  it("?seed-version=newer 第一次回舊版，之後回新版", async () => {
    const s = seeded();
    expect((await get(s.app, "?seed-version=newer")).commit).toBe("1".repeat(40));
    expect((await get(s.app, "?seed-version=newer")).commit).toBe("2".repeat(40));
    expect((await get(s.app, "?seed-version=newer")).commit).toBe("2".repeat(40));
    expect(s.calls()).toBe(0);
  });

  it("github 模式不看 ?seed-version", async () => {
    const app = setup({ env: { CONSOLE_COMMIT: COMMIT }, fetchCommitTime: async () => AT });
    expect((await get(app, "?seed-version=none")).commit).toBe(COMMIT);
  });
});
