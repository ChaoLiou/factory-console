// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Console, LoadEvent } from "../../shared/model.ts";
import { App } from "../App.tsx";
import { Providers } from "../Providers.tsx";
import { cleanupTestRoots, createTestRoot } from "../testRoots.ts";

const info: Console = { repo: "o/r", has_credential: true, source: "seed", now: "2026-01-01T00:00:00Z" };

// 假的 matchMedia：只認 max-width，寬度取自 width。其他查詢（色彩偏好）一律不符合。
let width = 1024;
const listeners = new Set<() => void>();

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  window.matchMedia = ((query: string) => {
    const m = /^\(max-width:\s*([\d.]+)px\)$/.exec(query);
    const cbs = new Map<EventListenerOrEventListenerObject, () => void>();
    return {
      get matches() {
        return m ? width <= Number(m[1]) : false;
      },
      media: query,
      onchange: null,
      addEventListener: (_: string, cb: EventListenerOrEventListenerObject) => {
        const f = (): void => (typeof cb === "function" ? cb(new Event("change")) : cb.handleEvent(new Event("change")));
        cbs.set(cb, f);
        listeners.add(f);
      },
      removeEventListener: (_: string, cb: EventListenerOrEventListenerObject) => {
        const f = cbs.get(cb);
        if (f) listeners.delete(f);
      },
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    };
  }) as typeof window.matchMedia;
});

beforeEach(() => {
  window.location.hash = "";
  window.sessionStorage.clear();
  width = 1024;
  vi.stubGlobal(
    "fetch",
    async () =>
      new Response(
        ([{ type: "ready", info, tasks: [] }, { type: "relations", body: { status: "ok", relations: {} } }] as LoadEvent[])
          .map((e) => `${JSON.stringify(e)}\n`)
          .join(""),
      ),
  );
});

afterEach(() => {
  expect(cleanupTestRoots(), "測試結束時還有沒清掉的計時器").toBe(0);
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

async function mount(w: number): Promise<HTMLElement> {
  width = w;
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

const isMobileShell = (h: HTMLElement): boolean => h.querySelector(".m-shell") !== null;
const isDesktopShell = (h: HTMLElement): boolean => h.querySelector(".shell") !== null;

describe("寬度切換", () => {
  it("639 像素寬是手機外殼", async () => {
    const host = await mount(639);
    expect(isMobileShell(host)).toBe(true);
    expect(isDesktopShell(host)).toBe(false);
  });

  it("640 像素寬是現有外殼", async () => {
    const host = await mount(640);
    expect(isMobileShell(host)).toBe(false);
    expect(isDesktopShell(host)).toBe(true);
  });

  it("視窗改大小時跟著換", async () => {
    const host = await mount(1024);
    expect(isDesktopShell(host)).toBe(true);
    width = 500;
    await act(async () => {
      for (const f of [...listeners]) f();
    });
    expect(isMobileShell(host)).toBe(true);
    width = 800;
    await act(async () => {
      for (const f of [...listeners]) f();
    });
    expect(isDesktopShell(host)).toBe(true);
  });

  it("按「電腦版」之後 639 像素寬也是現有外殼，並記在 sessionStorage", async () => {
    const host = await mount(639);
    const link = [...host.querySelectorAll("a")].find((a) => a.textContent === "電腦版")!;
    await act(async () => {
      link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    });
    expect(window.sessionStorage.length).toBe(1);
    expect(isDesktopShell(host)).toBe(true);
    expect(isMobileShell(host)).toBe(false);
  });

  it("已經記著「要電腦版」：重新載入 639 像素寬仍是現有外殼", async () => {
    await mount(639);
    document.body.innerHTML = "";
    window.sessionStorage.setItem("console.want-desktop", "1");
    const host = await mount(639);
    expect(isDesktopShell(host)).toBe(true);
  });
});

describe("手機外殼", () => {
  it("標題、底部導覽只有「等你決定」一項、有「電腦版」連結、首頁內容是等你決定清單", async () => {
    const host = await mount(390);
    expect(host.querySelector(".m-header")!.textContent).toContain("工廠控制台");
    const nav = [...host.querySelectorAll(".m-nav a")].map((a) => a.textContent);
    expect(nav).toEqual(["等你決定"]);
    expect([...host.querySelectorAll("a")].map((a) => a.textContent)).toContain("電腦版");
    expect(host.querySelector(".m-main")!.textContent).toBe("沒有等你決定的");
  });

  it("規格關卡與回答畫面（E、F 塊）還沒有，內容區寫建置中", async () => {
    window.location.hash = "#/m/spec/x";
    const host = await mount(390);
    expect(host.querySelector(".m-main")!.textContent).toBe("手機版建置中");
  });

  it("三條手機路由都畫手機外殼，而且都有「電腦版」連結", async () => {
    for (const hash of ["#/m", "#/m/spec/x", "#/m/answer/5", "#/m/answer/zzz"]) {
      document.body.innerHTML = "";
      window.location.hash = hash;
      const host = await mount(390);
      expect(isMobileShell(host), hash).toBe(true);
      expect([...host.querySelectorAll("a")].map((a) => a.textContent), hash).toContain("電腦版");
    }
  });

  it("電腦寬度開手機路由：畫現有外殼的首頁", async () => {
    window.location.hash = "#/m/spec/x";
    const host = await mount(1024);
    expect(isDesktopShell(host)).toBe(true);
    expect(host.textContent).toContain("產品產線");
  });

  it("執行時不插 <style>", async () => {
    await mount(390);
    expect(document.querySelectorAll("style")).toHaveLength(0);
  });
});

describe("手機樣式", () => {
  const css = readFileSync(join(import.meta.dirname, "mobile.css"), "utf8");

  it("可以按的東西 min-height: 44px", () => {
    expect(css).toMatch(/min-height:\s*44px/);
  });

  it("內容 overflow-wrap: anywhere", () => {
    expect(css).toMatch(/overflow-wrap:\s*anywhere/);
  });

  it("頁面不橫向捲動", () => {
    expect(css).toMatch(/overflow-x:\s*hidden/);
  });

  it("main.tsx 匯入它，由建置產成靜態 CSS", () => {
    expect(readFileSync(join(import.meta.dirname, "..", "main.tsx"), "utf8")).toContain('import "./mobile/mobile.css"');
  });
});
