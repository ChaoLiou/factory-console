// @vitest-environment jsdom
import { join, resolve } from "node:path";
import { act } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Console, LoadEvent, Task } from "../../shared/model.ts";
import { createApp } from "../../server/app.ts";
import { loadDispatchTable } from "../../server/line/table.ts";
import { dispatchStatePath, readDispatchState } from "../../server/local/dispatch-state.ts";
import { createSeedSource } from "../../server/source/seed.ts";
import { App } from "../App.tsx";
import { Providers } from "../Providers.tsx";
import { cleanupTestRoots, createTestRoot } from "../testRoots.ts";

const ROOT = resolve(import.meta.dirname, "..", "..", "..");
const seedDir = join(ROOT, "seed");
const HOST = "127.0.0.1:4870";

const server = createApp({
  port: 4870,
  repo: "seed/example",
  source: "seed",
  hasCredential: () => false,
  webRoot: "/nonexistent",
  reader: createSeedSource(seedDir),
  line: {
    table: loadDispatchTable(ROOT),
    account: "seed-owner",
    dispatchRecords: () => readDispatchState(dispatchStatePath({ source: "seed", local_path: ROOT, seedDir })),
    traces: () => ({ get: () => [] }),
  },
});
const get = (p: string) => server.request(p, { headers: { Host: HOST } });
const info = (await (await get("/api/console")).json()) as Console;
const tasks = ((await (await get("/api/tasks")).json()) as { tasks: Task[] }).tasks;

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

beforeEach(() => {
  window.location.hash = "";
});

afterEach(() => {
  expect(cleanupTestRoots(), "測試結束時還有沒清掉的計時器").toBe(0);
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

async function mountAt(hash: string): Promise<HTMLElement> {
  window.location.hash = hash;
  const events: LoadEvent[] = [
    { type: "ready", info, tasks },
    ...(["specs", "traces", "relations"] as const).map((key) => ({ type: "done", key, total: null }) as LoadEvent),
    { type: "relations", body: { status: "ok", relations: {} } },
  ];
  vi.stubGlobal("fetch", async (url: string) => {
    if (url === "/api/load") return new Response(events.map((e) => `${JSON.stringify(e)}\n`).join(""));
    return new Response("nope", { status: 500 });
  });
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
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
  return host;
}

const waiting = (): Task => tasks.find((t) => t.state === "open" && t.place?.state === "waiting")!;

describe("App 的 decide 路由", () => {
  it("#/decide/<編號> 畫決定頁的三欄，沒有拋錯", async () => {
    const t = waiting();
    const host = await mountAt(`#/decide/${t.number}`);
    expect(host.querySelector(".loading-screen")).toBeNull();
    expect(host.querySelector(".decision-layout")).not.toBeNull();
    expect(host.querySelector('[data-column="decision"]')).not.toBeNull();
    expect(host.querySelector('[data-column="related"]')).not.toBeNull();
    expect(host.querySelector('[data-column="main"]')).not.toBeNull();
    expect(host.textContent).toContain(t.title);
    expect(host.textContent).not.toContain("找不到");
  });

  it("頂端下面一行是麵包屑：前兩段連到產線，最後一段連到任務詳細頁", async () => {
    const t = waiting();
    const host = await mountAt(`#/decide/${t.number}`);
    const crumbs = [...host.querySelectorAll<HTMLAnchorElement>("nav[aria-label] a, .breadcrumb a")];
    const hrefs = crumbs.map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("#/");
    expect(hrefs).toContain(`#/task/${t.number}`);
    const last = crumbs.find((a) => a.getAttribute("href") === `#/task/${t.number}`)!;
    expect(last.textContent).toBe(`#${t.number} · 看任務詳細`);
    expect(crumbs.find((a) => a.textContent === t.place!.box)?.getAttribute("href")).toBe("#/");
  });

  it("上一筆與下一筆是 <a>，點了不打 API", async () => {
    const q = tasks.filter((t) => t.state === "open" && t.place?.state === "waiting");
    expect(q.length).toBeGreaterThanOrEqual(3);
    const host = await mountAt(`#/decide/${waiting().number}`);
    const pager = host.querySelector(".decide-pager")!;
    expect(pager).not.toBeNull();
    expect(pager.querySelectorAll("button").length).toBe(0);
    for (const a of pager.querySelectorAll("a")) expect(a.getAttribute("href")).toMatch(/^#\/decide\/\d+$/);
  });

  it("任務不在等廠主的框：寫現在不在等你決定，頂端與主導覽照樣顯示", async () => {
    const t = tasks.find((x) => x.state === "open" && x.place?.state !== "waiting")!;
    const host = await mountAt(`#/decide/${t.number}`);
    expect(host.textContent).toContain(`#${t.number} 現在不在等你決定`);
    expect(host.querySelector(".decision-layout")).toBeNull();
    expect(host.querySelector('a[href="#/done"]')).not.toBeNull();
  });

  it("#/decide/abc 寫找不到 #abc，主導覽照樣顯示", async () => {
    const host = await mountAt("#/decide/abc");
    expect(host.textContent).toContain("找不到 #abc");
    expect(host.querySelector('a[href="#/done"]')).not.toBeNull();
  });
});
