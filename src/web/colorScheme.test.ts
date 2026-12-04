// @vitest-environment jsdom
import { useMantineColorScheme } from "@mantine/core";
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { COLOR_SCHEME_KEY } from "./colorScheme.ts";
import { theme } from "./theme.ts";
import { TestShell } from "./testing.tsx";

type Scheme = "light" | "dark" | "auto";
let setScheme: (s: Scheme) => void = () => {};
let systemDark = false;
let roots: Root[] = [];
// 記下還沒觸發也沒清掉的計時器。測試環境拆掉之後才觸發的計時器會碰到不存在的 document（#55）。
const pending = new Set<number>();
const realSetTimeout = window.setTimeout;
const realClearTimeout = window.clearTimeout;

function Probe(): ReactNode {
  const { setColorScheme } = useMantineColorScheme();
  setScheme = setColorScheme;
  return null;
}

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  systemDark = false;
  pending.clear();
  window.setTimeout = ((fn: () => void, ms?: number) => {
    const id = realSetTimeout(() => {
      pending.delete(id);
      fn();
    }, ms);
    pending.add(id);
    return id;
  }) as typeof window.setTimeout;
  window.clearTimeout = ((id?: number) => {
    if (id !== undefined) pending.delete(id);
    realClearTimeout(id);
  }) as typeof window.clearTimeout;
  window.matchMedia = ((query: string) => ({
    matches: systemDark,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
  window.localStorage.clear();
  document.documentElement.removeAttribute("data-mantine-color-scheme");
});

afterEach(() => {
  act(() => {
    for (const r of roots) r.unmount();
  });
  roots = [];
  document.body.innerHTML = "";
  window.setTimeout = realSetTimeout;
  window.clearTimeout = realClearTimeout;
  expect(pending.size, "測試結束時還有沒清掉的計時器").toBe(0);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const attr = (): string | null =>
  document.documentElement.getAttribute("data-mantine-color-scheme");

async function mount(): Promise<void> {
  const host = document.createElement("div");
  document.body.append(host);
  await act(async () => {
    const root = createRoot(host);
    roots.push(root);
    root.render(createElement(TestShell, null, createElement(Probe)));
  });
}

describe("色彩偏好（R6.2 到 R6.6、R6.11、R6.12、R6.13）", () => {
  it("沒有記住的值：預設 auto，系統亮就亮、系統暗就暗", async () => {
    await mount();
    expect(attr()).toBe("light");
    document.body.innerHTML = "";
    systemDark = true;
    await mount();
    expect(attr()).toBe("dark");
  });

  it("載入不寫 localStorage", async () => {
    await mount();
    expect(window.localStorage.length).toBe(0);
  });

  it("記住的值不合法：當沒有，照 auto，不報錯", async () => {
    window.localStorage.setItem(COLOR_SCHEME_KEY, "hotpink");
    systemDark = true;
    await mount();
    expect(attr()).toBe("dark");
  });

  it("記住的值合法：載入時照它", async () => {
    window.localStorage.setItem(COLOR_SCHEME_KEY, "dark");
    await mount();
    expect(attr()).toBe("dark");
  });

  it("切換立刻改根元素屬性，並寫進 localStorage", async () => {
    await mount();
    await act(async () => setScheme("dark"));
    expect(attr()).toBe("dark");
    expect(window.localStorage.getItem(COLOR_SCHEME_KEY)).toBe("dark");
    await act(async () => setScheme("light"));
    expect(attr()).toBe("light");
    expect(window.localStorage.getItem(COLOR_SCHEME_KEY)).toBe("light");
    await act(async () => setScheme("auto"));
    expect(window.localStorage.getItem(COLOR_SCHEME_KEY)).toBe("auto");
  });

  it("整個 localStorage 只有一個 key，值是三種之一", async () => {
    await mount();
    for (const s of ["dark", "light", "auto"] as const) {
      await act(async () => setScheme(s));
      expect(window.localStorage.length).toBe(1);
      expect(window.localStorage.key(0)).toBe(COLOR_SCHEME_KEY);
      expect(["light", "dark", "auto"]).toContain(window.localStorage.getItem(COLOR_SCHEME_KEY));
    }
  });

  it("localStorage 丟例外：照選擇套用、不記住、不報錯", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    const warn = vi.spyOn(console, "warn");
    const error = vi.spyOn(console, "error");
    await mount();
    expect(attr()).toBe("light");
    await act(async () => setScheme("dark"));
    expect(attr()).toBe("dark");
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it("切換期間 fetch 零次呼叫", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await mount();
    for (const s of ["dark", "light", "auto"] as const) await act(async () => setScheme(s));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("切回 auto：照系統目前的亮暗", async () => {
    systemDark = true;
    await mount();
    await act(async () => setScheme("auto"));
    expect(attr()).toBe("dark");
  });
});

describe("主題（R1.1）", () => {
  it("Mantine 的轉場動畫在主題裡是關的", () => {
    const comps = theme.components ?? {};
    for (const name of ["Popover", "Tooltip", "Menu", "Modal", "Drawer", "HoverCard"]) {
      const props = (comps[name] as { defaultProps?: { transitionProps?: { duration?: number } } })
        .defaultProps;
      expect(props?.transitionProps?.duration, name).toBe(0);
    }
  });
});
