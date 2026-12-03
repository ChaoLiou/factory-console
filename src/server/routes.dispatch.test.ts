import { describe, expect, it } from "vitest";
import { createApp } from "./app.ts";
import type { DispatchRunner } from "./dispatch/run.ts";

const PORT = 4870;
const HOST = `127.0.0.1:${PORT}`;
const ORIGIN = `http://127.0.0.1:${PORT}`;

function fakeRunner() {
  let starts = 0;
  let running = false;
  const runner: DispatchRunner = {
    state: () => ({ running, jobs: [], others: [], stdout: "", stderr: "" }),
    start() {
      if (running) return { ok: false, error: "上一輪派工還沒跑完" };
      starts++;
      running = true;
      return { ok: true };
    },
  };
  return { runner, starts: () => starts };
}

function make(source: "github" | "seed", hasCredential: boolean, runner: DispatchRunner) {
  return createApp({
    port: PORT,
    repo: "a/b",
    source,
    hasCredential: () => hasCredential,
    webRoot: "/nonexistent",
    dispatch: runner,
  });
}

const post = (app: ReturnType<typeof make>) =>
  app.request("/api/dispatch/run", {
    method: "POST",
    body: "{}",
    headers: { Host: HOST, Origin: ORIGIN, "Content-Type": "application/json" },
  });

describe("/api/dispatch", () => {
  it("POST 立刻回 ok，第二次在跑完前回失敗", async () => {
    const { runner, starts } = fakeRunner();
    const app = make("github", true, runner);
    expect(await (await post(app)).json()).toEqual({ ok: true });
    const second = await (await post(app)).json();
    expect(second.ok).toBe(false);
    expect(starts()).toBe(1);
    const state = await (await app.request("/api/dispatch", { headers: { Host: HOST } })).json();
    expect(state.running).toBe(true);
  });

  it("seed 模式回「預覽不跑派工」，沒有起子程序", async () => {
    const dir = "/nonexistent-dir";
    const { createDispatchRunner } = await import("./dispatch/run.ts");
    const app = make("seed", false, createDispatchRunner({ source: "seed", localPath: dir }));
    const body = await (await post(app)).json();
    expect(body).toEqual({ ok: false, error: "預覽不跑派工" });
    const state = await (await app.request("/api/dispatch", { headers: { Host: HOST } })).json();
    expect(state.stderr).toBe("");
  });

  it("github 模式沒有憑證時不起子程序", async () => {
    const { runner, starts } = fakeRunner();
    const body = await (await post(make("github", false, runner))).json();
    expect(JSON.stringify(body)).toContain("沒有憑證，按鈕不會送出");
    expect(starts()).toBe(0);
  });
});
