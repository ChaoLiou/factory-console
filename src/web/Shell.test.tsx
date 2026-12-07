// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanupTestRoots, createTestRoot } from "./testRoots.ts";
import type { PendingGate } from "../shared/gate-notify.ts";
import type { Console } from "../shared/model.ts";
import { Home } from "./Home.tsx";
import { Providers } from "./Providers.tsx";
import type { Route } from "./route.ts";
import { Shell } from "./Shell.tsx";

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

afterEach(() => {
  expect(cleanupTestRoots(), "測試結束時還有沒清掉的計時器").toBe(0);
  document.body.innerHTML = "";
  document.head.innerHTML = "";
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

const info: Console = { repo: "seed/example", has_credential: false } as Console;

async function render(i: Console, scheme?: "light" | "dark", route: Route = { page: "home" }): Promise<void> {
  const host = document.createElement("div");
  document.body.append(host);
  await act(async () => {
    createTestRoot(host).render(
      <Providers forceColorScheme={scheme}>
        <Shell info={i} route={route}>
          <Home tasks={[]} />
        </Shell>
      </Providers>,
    );
  });
}

describe("右上的通知提示（gate-notify）", () => {
  async function renderGate(gate?: PendingGate[]): Promise<void> {
    const host = document.createElement("div");
    document.body.append(host);
    await act(async () => {
      createTestRoot(host).render(
        <Providers forceColorScheme="light">
          <Shell info={info} route={{ page: "home" }} gate={gate}>
            <Home tasks={[]} />
          </Shell>
        </Providers>,
      );
    });
  }

  it("batch 是空的或沒給：不畫提示", async () => {
    await renderGate([]);
    expect(document.querySelector(".gate-tip")).toBeNull();
    document.body.innerHTML = "";
    await renderGate();
    expect(document.querySelector(".gate-tip")).toBeNull();
  });

  it("有 batch：畫出 GateTip，寫編號、標題、關卡", async () => {
    await renderGate([{ number: 7, title: "範例", gate: "驗證關卡", key: "7:驗證關卡" }]);
    const tip = document.querySelector<HTMLElement>('main .gate-tip[role="status"]')!;
    expect(tip.textContent).toContain("#7");
    expect(tip.textContent).toContain("範例");
    expect(tip.textContent).toContain("驗證關卡");
  });
});

describe("版面與側欄（R1.2、R4.7、R6.1）", () => {
  it("側欄有標題、三個頁內錨點連結，目標都在頁面上", async () => {
    await render(info);
    const side = document.querySelector("aside")!;
    expect(side.textContent).toContain("工廠控制台");
    const links = [...side.querySelectorAll("a")];
    expect(links.map((a) => a.textContent)).toEqual(["等廠主", "開著的", "關掉的"]);
    for (const a of links) {
      const href = a.getAttribute("href")!;
      expect(href.startsWith("#")).toBe(true);
      expect(document.getElementById(href.slice(1)), href).not.toBeNull();
    }
  });

  it("側欄有三選一的色彩切換：亮、暗、跟著系統", async () => {
    await render(info);
    const radios = [...document.querySelectorAll<HTMLInputElement>("aside input[type=radio]")];
    expect(radios.map((r) => r.value)).toEqual(["light", "dark", "auto"]);
    expect(radios.filter((r) => r.checked)).toHaveLength(1);
  });

  it("選「暗」立刻改根元素屬性，不呼叫 fetch", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    await render(info);
    f.mockClear(); // 首頁的派工按鈕掛載時自己會讀一次狀態，只量切換期間。
    const dark = document.querySelector<HTMLInputElement>('aside input[value="dark"]')!;
    await act(async () => {
      dark.click();
    });
    expect(document.documentElement.getAttribute("data-mantine-color-scheme")).toBe("dark");
    expect(f).not.toHaveBeenCalled();
  });

  it("沒有憑證時，內容區頂端有 repo 與「沒有憑證，按鈕不會送出」，而且不在側欄", async () => {
    await render(info);
    const main = document.querySelector("main")!;
    expect(main.textContent).toContain("seed/example");
    expect(main.textContent).toContain("沒有憑證，按鈕不會送出");
    expect(document.querySelector("aside")!.textContent).not.toContain("沒有憑證");
  });

  it("有憑證時不標沒有憑證", async () => {
    await render({ ...info, has_credential: true });
    expect(document.body.textContent).not.toContain("沒有憑證");
  });

  it("內容區頂端的順序：repo 標記、主導覽、內容", async () => {
    await render(info);
    const main = document.querySelector("main")!;
    const nav = main.querySelector('nav[aria-label="主導覽"]')!;
    expect(nav).not.toBeNull();
    expect(document.querySelector("aside")!.querySelector('nav[aria-label="主導覽"]')).toBeNull();
    const top = main.textContent!.indexOf("seed/example");
    expect(top).toBeGreaterThanOrEqual(0);
    const before = nav.compareDocumentPosition(main.querySelector("#waiting")!);
    expect(before & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("規格內頁：主導覽「規格列表」帶 aria-current，有麵包屑", async () => {
    await render(info, undefined, { page: "spec", name: "alpha" });
    const cur = [...document.querySelectorAll('nav[aria-label="主導覽"] [aria-current="page"]')];
    expect(cur.map((a) => a.textContent)).toEqual(["規格列表"]);
    expect(document.querySelector('nav[aria-label="麵包屑"]')).not.toBeNull();
  });

  it("點導覽不呼叫 fetch", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    await render(info, undefined, { page: "specs" });
    f.mockClear();
    const a = document.querySelector<HTMLAnchorElement>('nav[aria-label="主導覽"] a')!;
    await act(async () => {
      a.click();
    });
    expect(f).not.toHaveBeenCalled();
  });

  it("執行時不插 <style>", async () => {
    await render(info, "light");
    expect(document.querySelectorAll("style")).toHaveLength(0);
  });
});
