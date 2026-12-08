// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Console, LoadEvent } from "../../shared/model.ts";
import { App } from "../App.tsx";
import type { Route } from "../route.ts";
import { MobileShell } from "./MobileShell.tsx";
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

async function renderShell(props: { info?: Console | null; route?: Route }, force: boolean = true): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createTestRoot(host);
  await act(async () => {
    root.render(
      <Providers {...(force ? { forceColorScheme: "light" as const } : {})}>
        <MobileShell {...props} />
      </Providers>,
    );
  });
  return host;
}

const chipButton = (h: HTMLElement): HTMLElement | null => h.querySelector<HTMLElement>(".m-header .repo-chip-button");
const themeButton = (h: HTMLElement): HTMLElement | null => h.querySelector<HTMLElement>('.m-header button[aria-label="色彩"]');
const popover = (h: HTMLElement): HTMLElement | null => h.querySelector<HTMLElement>(".m-header .repo-popover");

describe("手機頂端", () => {
  it("給 info 與 route：依序是標題、repo 元件、亮暗按鈕", async () => {
    const host = await renderShell({ info, route: { page: "home" } });
    const order = [...host.querySelectorAll(".m-header h1, .m-header .repo-chip, .m-header .theme-menu")].map((e) => e.tagName === "H1" ? "title" : e.className);
    expect(order).toEqual(["title", "repo-chip", "theme-menu"]);
    expect(chipButton(host)!.textContent).toContain("o/r");
  });

  it("沒給 info：沒有 repo 元件，但有亮暗按鈕", async () => {
    const host = await renderShell({});
    expect(host.querySelector(".m-header .repo-chip")).toBeNull();
    expect(themeButton(host)).not.toBeNull();
  });

  it("沒憑證：repo 元件上有紅點；有憑證沒有", async () => {
    const no = await renderShell({ info: { ...info, has_credential: false }, route: { page: "home" } });
    expect(no.querySelector(".m-header .repo-chip-dot")).not.toBeNull();
    const yes = await renderShell({ info, route: { page: "home" } });
    expect(yes.querySelector(".m-header .repo-chip-dot")).toBeNull();
  });

  it("點 repo 元件浮層出現：全名、憑證狀態、「HH:MM 更新」；Escape 收起", async () => {
    const host = await renderShell({ info, route: { page: "home" } });
    expect(popover(host)).toBeNull();
    await act(async () => chipButton(host)!.click());
    const pop = popover(host)!;
    expect(pop.textContent).toContain("o/r");
    expect(pop.textContent).toContain("有憑證，按鈕會送出");
    expect(pop.textContent).toMatch(/\d\d:\d\d( UTC)? 更新/);
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(popover(host)).toBeNull();
  });

  it("info 為 null：元件文字是「還沒有資料」", async () => {
    const host = await renderShell({ info: null, route: { page: "home" } });
    expect(chipButton(host)!.textContent).toBe("還沒有資料");
  });

  it("亮暗按鈕展開三個 icon 選項；選暗之後 localStorage 是 dark", async () => {
    window.localStorage.clear();
    const host = await renderShell({}, false);
    await act(async () => themeButton(host)!.click());
    const items = [...host.querySelectorAll<HTMLElement>('.m-header [role="menuitemradio"]')];
    expect(items.map((i) => i.getAttribute("aria-label"))).toEqual(["亮", "暗", "跟著系統"]);
    for (const i of items) expect(i.textContent).toBe("");
    await act(async () => items[1]!.click());
    expect(window.localStorage.getItem("console-color-scheme")).toBe("dark");
    window.localStorage.clear();
  });

  it("整個 App 的手機寬：頂端有 repo 元件與亮暗按鈕", async () => {
    const host = await mount(390);
    expect(chipButton(host)!.textContent).toContain("o/r");
    expect(themeButton(host)).not.toBeNull();
  });
});

describe("手機樣式", () => {
  const css = readFileSync(join(import.meta.dirname, "mobile.css"), "utf8");

  it("頂端：repo 最大寬 150px、浮層左右貼齊 12px、亮暗選項 44px", () => {
    expect(css).toMatch(/\.m-header \.repo-chip-button[^{]*\{[^}]*max-width:\s*150px/);
    expect(css).toMatch(/\.m-header \.repo-popover[^{]*\{[^}]*left:\s*12px[^}]*right:\s*12px/);
    expect(css).toMatch(/\.m-header \.theme-menu-item[^{]*\{[^}]*height:\s*44px/);
  });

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
