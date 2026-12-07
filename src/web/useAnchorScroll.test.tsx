// @vitest-environment jsdom
import { act, useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanupTestRoots, createTestRoot } from "./testRoots.ts";
import { Home } from "./Home.tsx";
import { Providers } from "./Providers.tsx";
import { parseRoute, type Route } from "./route.ts";
import { Shell } from "./Shell.tsx";
import { useAnchorScroll } from "./useAnchorScroll.ts";

// 與 main.tsx 的 App 同一個形狀：hash 決定頁，首頁的區塊只在首頁頁才存在。
function Harness(): ReactNode {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onHash = (): void => setRoute(parseRoute(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  useAnchorScroll(route);
  return (
    <Shell info={{ repo: "seed/example", has_credential: false } as never} route={route}>
      {route.page === "home" ? <Home tasks={[]} /> : <p id="spec-page">規格頁</p>}
    </Shell>
  );
}

const scrolled: string[] = [];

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
  Element.prototype.scrollIntoView = function (this: Element): void {
    scrolled.push(this.id);
  };
});

afterEach(() => {
  expect(cleanupTestRoots(), "測試結束時還有沒清掉的計時器").toBe(0);
  document.body.innerHTML = "";
  document.head.innerHTML = "";
  window.localStorage.clear();
  scrolled.length = 0;
  window.location.hash = "";
  vi.unstubAllGlobals();
});

async function mount(): Promise<void> {
  const host = document.createElement("div");
  document.body.append(host);
  await act(async () => {
    createTestRoot(host).render(
      <Providers>
        <Harness />
      </Providers>,
    );
  });
}

const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 20));

async function go(hash: string): Promise<void> {
  await act(async () => {
    window.location.hash = hash;
    await tick();
  });
}

describe("回首頁之後捲到那一區、上一頁回得到規格頁", () => {
  it("從規格頁點側欄的連結：回首頁並捲到對應區塊", async () => {
    window.location.hash = "#/specs/console-ui";
    await mount();
    expect(document.getElementById("open")).toBeNull();
    const link = document.querySelector<HTMLAnchorElement>('aside a[href="#open"]')!;
    await act(async () => {
      link.click();
      await tick();
    });
    expect(document.getElementById("open")).not.toBeNull();
    expect(scrolled).toEqual(["open"]);
  });

  it("三個錨點各捲到自己的區塊", async () => {
    window.location.hash = "#/specs";
    await mount();
    for (const id of ["waiting", "open", "closed"]) {
      scrolled.length = 0;
      await go("#/specs");
      await go(`#${id}`);
      expect(scrolled, id).toEqual([id]);
    }
  });

  it("上一頁回到原本的規格頁", async () => {
    window.location.hash = "#/specs/console-ui";
    await mount();
    await go("#waiting");
    expect(document.getElementById("waiting")).not.toBeNull();
    await act(async () => {
      window.history.back();
      await tick();
    });
    expect(window.location.hash).toBe("#/specs/console-ui");
    expect(document.getElementById("spec-page")).not.toBeNull();
  });

  it("沒有錨點的首頁（#/）不捲動", async () => {
    window.location.hash = "#/specs";
    await mount();
    await go("#/");
    expect(scrolled).toEqual([]);
  });
});
