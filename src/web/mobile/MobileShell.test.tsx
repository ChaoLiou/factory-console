// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Console } from "../../shared/model.ts";
import { Providers } from "../Providers.tsx";
import type { Route } from "../route.ts";
import { cleanupTestRoots, createTestRoot } from "../testRoots.ts";
import { MobileMore } from "./MobileMore.tsx";
import { MobileShell, tabOf } from "./MobileShell.tsx";

const info: Console = { repo: "acme/widgets", has_credential: true, source: "seed", now: "2026-01-01T00:00:00Z" };

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
});

beforeEach(() => {
  window.sessionStorage.clear();
});

afterEach(() => {
  expect(cleanupTestRoots(), "測試結束時還有沒清掉的計時器").toBe(0);
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

async function renderShell(props: { route?: Route; pending?: number | null; info?: Console | null }): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createTestRoot(host);
  await act(async () => {
    root.render(
      <Providers forceColorScheme="light">
        <MobileShell info={props.info === undefined ? info : props.info} {...(props.route ? { route: props.route } : {})} skipped={[]} pending={props.pending ?? null}>
          <p>內容</p>
        </MobileShell>
      </Providers>,
    );
  });
  return host;
}

const tabs = (h: HTMLElement): HTMLAnchorElement[] => [...h.querySelectorAll<HTMLAnchorElement>(".m-tabs a")];
const label = (a: HTMLElement): string => a.querySelector(".m-tab-label")!.textContent ?? "";

describe("手機頂端", () => {
  it("只有「Fac Console」與鈴鐺，沒有 repo 名、組織名、派工、新任務、亮暗切換", async () => {
    const host = await renderShell({ route: { page: "m-home" } });
    const header = host.querySelector(".m-header")!;
    const text = header.textContent ?? "";
    expect(header.querySelector(".m-repo")!.textContent).toBe("Fac Console");
    for (const bad of ["工廠控制台", "widgets", "acme", "派工", "新任務"]) expect(text, bad).not.toContain(bad);
    expect(header.querySelector('button[aria-label="跳過的通知"]')).not.toBeNull();
    expect(header.querySelector('button[aria-label="色彩"]')).toBeNull();
    expect(header.querySelector("h1")).toBeNull();
  });

  it("沒有資料時照樣寫「Fac Console」", async () => {
    const host = await renderShell({ info: null });
    expect(host.querySelector(".m-header")!.textContent).toContain("Fac Console");
  });

  it("每頁都沒有「電腦版」連結（只在更多頁）", async () => {
    const host = await renderShell({ route: { page: "m-home" } });
    expect([...host.querySelectorAll("a")].map((a) => a.textContent)).not.toContain("電腦版");
  });
});

describe("底部分頁列", () => {
  it("五格依序：產線、待決定、已完成、規格書、更多，各有圖示", async () => {
    const host = await renderShell({ route: { page: "m-home" } });
    expect(tabs(host).map(label)).toEqual(["產線", "待決定", "已完成", "規格書", "更多"]);
    expect(tabs(host).map((a) => a.getAttribute("href"))).toEqual(["#/m/line", "#/m", "#/m/done", "#/m/specs", "#/m/more"]);
    for (const a of tabs(host)) expect(a.querySelector("svg"), label(a)).not.toBeNull();
  });

  const cases: [Route, string][] = [
    [{ page: "m-line" }, "產線"],
    [{ page: "m-home" }, "待決定"],
    [{ page: "m-spec", name: "x" }, "待決定"],
    [{ page: "m-answer", number: 5, raw: "5" }, "待決定"],
    [{ page: "m-done" }, "已完成"],
    [{ page: "m-specs" }, "規格書"],
    [{ page: "m-spec-view", name: "x" }, "規格書"],
    [{ page: "m-learn", lesson: null }, "更多"],
    [{ page: "m-more" }, "更多"],
  ];
  for (const [route, tab] of cases) {
    it(`${route.page} → aria-current 在「${tab}」，只有一格`, async () => {
      const host = await renderShell({ route });
      const current = tabs(host).filter((a) => a.getAttribute("aria-current") === "page");
      expect(current.map(label)).toEqual([tab]);
      expect(tabOf(route)).not.toBeNull();
    });
  }

  it("桌面路由不屬於任何一格", async () => {
    const host = await renderShell({ route: { page: "home" } });
    expect(tabs(host).filter((a) => a.hasAttribute("aria-current"))).toHaveLength(0);
  });

  it("待決定筆數：0 與 null 不畫，3 畫 3，100 畫 99+，99 畫 99", async () => {
    const badge = async (pending: number | null): Promise<string | null> => {
      document.body.innerHTML = "";
      const host = await renderShell({ route: { page: "m-home" }, pending });
      return host.querySelector(".m-badge")?.textContent ?? null;
    };
    expect(await badge(0)).toBeNull();
    expect(await badge(null)).toBeNull();
    expect(await badge(3)).toBe("3");
    expect(await badge(99)).toBe("99");
    expect(await badge(100)).toBe("99+");
    expect(await badge(250)).toBe("99+");
  });

  it("筆數只掛在「待決定」那一格", async () => {
    const host = await renderShell({ route: { page: "m-line" }, pending: 4 });
    const withBadge = tabs(host).filter((a) => a.querySelector(".m-badge") !== null);
    expect(withBadge.map(label)).toEqual(["待決定"]);
  });

  it("決定頁、答覆頁、規格書內頁都還有分頁列", async () => {
    for (const route of [{ page: "m-spec", name: "x" }, { page: "m-answer", number: 1, raw: "1" }, { page: "m-spec-view", name: "x" }] as Route[]) {
      document.body.innerHTML = "";
      const host = await renderShell({ route });
      expect(tabs(host), route.page).toHaveLength(5);
    }
  });
});

describe("手機樣式（外殼）", () => {
  const css = readFileSync(join(import.meta.dirname, "mobile.css"), "utf8");
  it("頂端 min-height 48px", () => {
    expect(css).toMatch(/\.m-header\s*\{[^}]*min-height:\s*48px/);
  });
  it("分頁列 position: fixed、min-height 56px、每格 44px 以上、讓出 safe area", () => {
    expect(css).toMatch(/\.m-tabs\s*\{[^}]*position:\s*fixed/);
    expect(css).toMatch(/\.m-tabs\s*\{[^}]*min-height:\s*56px/);
    expect(css).toMatch(/\.m-tabs[^{]*\{[^}]*padding-bottom:\s*env\(safe-area-inset-bottom/);
  });
  it("內容區留出分頁列高度與 safe area", () => {
    expect(css).toMatch(/\.m-main\s*\{[^}]*padding-bottom:\s*calc\([^)]*56px[^)]*env\(safe-area-inset-bottom/);
  });
});

async function renderMore(): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createTestRoot(host);
  await act(async () => {
    root.render(
      <Providers forceColorScheme="light">
        <MobileMore />
      </Providers>,
    );
  });
  return host;
}

describe("更多頁", () => {
  it("剛好三項：前情知識、亮暗切換、電腦版", async () => {
    const host = await renderMore();
    const items = [...host.querySelectorAll(".m-more-item")];
    expect(items).toHaveLength(3);
    expect(items[0]!.textContent).toContain("前情知識");
    expect(items[1]!.textContent).toContain("亮暗切換");
    expect(items[2]!.textContent).toContain("電腦版");
    expect(items[0]!.querySelector("a")!.getAttribute("href")).toBe("#/m/learn");
  });

  it("按電腦版：sessionStorage 的 console.want-desktop 是 1，連到 #/", async () => {
    const host = await renderMore();
    const link = [...host.querySelectorAll("a")].find((a) => a.textContent === "電腦版")!;
    expect(link.getAttribute("href")).toBe("#/");
    await act(async () => {
      link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    });
    expect(window.sessionStorage.getItem("console.want-desktop")).toBe("1");
  });

  it("切換亮暗：fetch 零次", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    const host = await renderMore();
    await act(async () => host.querySelector<HTMLElement>('button[aria-label="色彩"]')!.click());
    const items = [...host.querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
    expect(items).toHaveLength(3);
    await act(async () => items[1]!.click());
    expect(f).not.toHaveBeenCalled();
    window.localStorage.clear();
  });
});
