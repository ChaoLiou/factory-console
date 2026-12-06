// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Console, LoadEvent } from "../shared/model.ts";
import { App } from "./App.tsx";
import { Providers } from "./Providers.tsx";
import { cleanupTestRoots, createTestRoot } from "./testRoots.ts";

beforeAll(() => {
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
});

const info: Console = { repo: "o/r", has_credential: true, source: "seed", now: "2026-01-01T00:00:00Z" };

function stubLoad(events: LoadEvent[]): void {
  vi.stubGlobal("fetch", async (url: string) => {
    if (url === "/api/load") return new Response(events.map((e) => `${JSON.stringify(e)}\n`).join(""));
    return new Response("nope", { status: 500 });
  });
}

beforeEach(() => {
  window.location.hash = "";
});

afterEach(() => {
  expect(cleanupTestRoots(), "測試結束時還有沒清掉的計時器").toBe(0);
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

async function mount(): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createTestRoot(host);
  await act(async () => {
    root.render(
      <Providers forceColorScheme="light">
        <App />
      </Providers>,
    );
  });
  // 讓串流讀完
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
  return host;
}

describe("App 接上 useLoad", () => {
  it("收到 ready 之後畫首頁，讀取畫面消失", async () => {
    stubLoad([{ type: "ready", info, tasks: [] }, { type: "relations", body: { status: "ok", relations: {} } }]);
    const host = await mount();
    expect(host.querySelector(".loading-screen")).toBeNull();
    expect(host.textContent).toContain("產品產線");
  });

  const doneLate = (["specs", "traces", "relations"] as const).map((key) => ({ type: "done", key, total: null }) as LoadEvent);

  it("ready 之後網址是 #/task/n：三類不擋還沒 done 時畫讀取畫面，done 之後畫任務頁", async () => {
    window.location.hash = "#/task/99999";
    stubLoad([{ type: "ready", info, tasks: [] }]);
    const waiting = await mount();
    expect(waiting.querySelector(".loading-screen")).not.toBeNull();
    expect(waiting.textContent).not.toContain("找不到 #99999");
    document.body.innerHTML = "";
    stubLoad([{ type: "ready", info, tasks: [] }, ...doneLate, { type: "relations", body: { status: "ok", relations: {} } }]);
    const host = await mount();
    expect(host.querySelector(".loading-screen")).toBeNull();
    expect(host.textContent).toContain("找不到 #99999");
  });

  it("網址是首頁：ready 之後就畫首頁，不等三類不擋的", async () => {
    stubLoad([{ type: "ready", info, tasks: [] }, { type: "run", key: "specs" }]);
    const host = await mount();
    expect(host.querySelector(".loading-screen")).toBeNull();
    expect(host.textContent).toContain("產品產線");
  });

  it("非首頁、不擋類 fail：留在讀取畫面，原因原文", async () => {
    window.location.hash = "#/specs";
    stubLoad([{ type: "ready", info, tasks: [] }, { type: "fail", key: "specs", reason: "規格讀不了" }]);
    const host = await mount();
    expect(host.querySelector(".loading-screen")).not.toBeNull();
    expect(host.textContent).toContain("規格讀不了");
  });

  it("ready 還沒到就畫讀取畫面", async () => {
    stubLoad([{ type: "run", key: "console" }]);
    const host = await mount();
    expect(host.querySelector(".loading-screen")).not.toBeNull();
  });

  it("收到 fail 之後畫面還是讀取畫面，原因在上面", async () => {
    stubLoad([{ type: "run", key: "tasks" }, { type: "fail", key: "tasks", reason: "找不到讀取來源" }]);
    const host = await mount();
    expect(host.querySelector(".loading-screen")).not.toBeNull();
    expect(host.textContent).toContain("找不到讀取來源");
    expect(host.textContent).not.toContain("產品產線");
  });

  it("main.tsx 裡沒有「讀取中」三個字", () => {
    expect(readFileSync(join(import.meta.dirname, "main.tsx"), "utf8")).not.toContain("讀取中");
  });
});
