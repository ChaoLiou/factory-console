// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { PendingGate } from "../../shared/gate-notify.ts";
import { Providers } from "../Providers.tsx";
import { cleanupTestRoots, createTestRoot } from "../testRoots.ts";
import type { DesktopState } from "./desktop.ts";
import { GateTip } from "./GateTip.tsx";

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
});

afterEach(() => {
  expect(cleanupTestRoots(), "測試結束時還有沒清掉的計時器").toBe(0);
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

const g = (number: number, gate: PendingGate["gate"] = "驗證關卡", title = `標題${number}`, auto = false): PendingGate => ({
  number,
  title,
  gate,
  key: `${number}:${gate}`,
  handling: auto ? "auto" : "owner",
});

async function mount(batch: PendingGate[], permission: DesktopState = "granted"): Promise<{ host: HTMLElement; rerender: (b: PendingGate[]) => Promise<void> }> {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createTestRoot(host);
  const render = (b: PendingGate[]): Promise<void> =>
    act(async () => {
      root.render(
        <Providers forceColorScheme="light">
          <GateTip batch={b} permission={permission} />
        </Providers>,
      );
    });
  await render(batch);
  return { host, rerender: render };
}

async function show(batch: PendingGate[], permission: DesktopState = "granted"): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createTestRoot(host);
  await act(async () => {
    root.render(
      <Providers forceColorScheme="light">
        <GateTip batch={batch} permission={permission} />
      </Providers>,
    );
  });
  return host;
}

const buttons = (host: HTMLElement): string[] => [...host.querySelectorAll("button")].map((b) => b.textContent ?? "");

describe("GateTip 內容", () => {
  it("沒有新到時不畫", async () => {
    const host = await show([]);
    expect(host.querySelector(".gate-tip")).toBeNull();
  });

  it("一筆：編號、標題、關卡；容器 role=status", async () => {
    const host = await show([g(109, "驗證關卡", "某標題")]);
    const box = host.querySelector(".gate-tip")!;
    expect(box.getAttribute("role")).toBe("status");
    expect(box.textContent).toContain("#109");
    expect(box.textContent).toContain("某標題");
    expect(box.textContent).toContain("驗證關卡");
    expect(box.textContent).not.toContain("另外");
  });

  it("代處理那一行帶「代處理」，要介入的不帶", async () => {
    const host = await show([g(1, "驗證關卡", "甲", true), g(2, "審查關卡", "乙")]);
    const rows = [...host.querySelectorAll(".gate-tip-row")];
    expect(rows[0]!.querySelector("[data-auto-mark]")?.textContent).toContain("代處理");
    expect(rows[1]!.querySelector("[data-auto-mark]")).toBeNull();
    expect(rows[1]!.textContent).not.toContain("代處理");
  });

  it("四筆：列三筆，寫另外 1 筆", async () => {
    const host = await show([g(1), g(2), g(3), g(4)]);
    expect(host.querySelectorAll(".gate-tip-row")).toHaveLength(3);
    expect(host.textContent).toContain("另外 1 筆");
    expect(host.textContent).not.toContain("#4");
  });

  it("三筆：沒有另外", async () => {
    const host = await show([g(1), g(2), g(3)]);
    expect(host.textContent).not.toContain("另外");
  });

  it("標題空字串寫（沒有標題）", async () => {
    const host = await show([g(5, "待裁決", "")]);
    expect(host.textContent).toContain("（沒有標題）");
  });

  it("很長的標題在列裡，樣式帶 overflow-wrap: anywhere", async () => {
    const long = "長".repeat(300);
    const host = await show([g(6, "規格關卡", long)]);
    expect(host.querySelector(".gate-tip-row")!.textContent).toContain(long);
    const css = readFileSync(join(import.meta.dirname, "../styles.css"), "utf8");
    expect(css).toMatch(/\.gate-tip\s*\{[^}]*overflow-wrap:\s*anywhere/);
    expect(css).toMatch(/\.gate-tip-row\s*\{[^}]*overflow-wrap:\s*anywhere/);
  });
});

describe("GateTip 權限", () => {
  it("granted：沒有末行說明、沒有允許按鈕", async () => {
    const host = await show([g(1)], "granted");
    expect(host.textContent).not.toContain("只在頁內提示，沒有桌面通知");
    expect(buttons(host)).toEqual(["知道了"]);
  });

  it("default：末行、有允許按鈕", async () => {
    const host = await show([g(1)], "default");
    expect(host.textContent).toContain("只在頁內提示，沒有桌面通知");
    expect(buttons(host)).toEqual(["允許桌面通知", "知道了"]);
  });

  it("denied：末行、寫明已拒絕、沒有允許按鈕", async () => {
    const host = await show([g(1)], "denied");
    expect(host.textContent).toContain("只在頁內提示，沒有桌面通知");
    expect(host.textContent).toContain("瀏覽器已拒絕桌面通知");
    expect(buttons(host)).toEqual(["知道了"]);
  });

  it("unsupported：末行、沒有允許按鈕", async () => {
    const host = await show([g(1)], "unsupported");
    expect(host.textContent).toContain("只在頁內提示，沒有桌面通知");
    expect(buttons(host)).toEqual(["知道了"]);
  });

  it("按允許才呼叫 requestPermission", async () => {
    const request = vi.fn(async () => "granted");
    vi.stubGlobal("Notification", { permission: "default", requestPermission: request });
    const host = await show([g(1)], "default");
    expect(request).not.toHaveBeenCalled();
    await act(async () => {
      host.querySelector("button")!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(request).toHaveBeenCalledTimes(1);
  });
});

describe("GateTip 關掉與取代", () => {
  it("按知道了收起；下一批新到取代它", async () => {
    const first = [g(1)];
    const { host, rerender } = await mount(first);
    await act(async () => {
      host.querySelector("button")!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(host.querySelector(".gate-tip")).toBeNull();
    await rerender([g(2)]);
    expect(host.querySelector(".gate-tip")).not.toBeNull();
    expect(host.textContent).toContain("#2");
  });

  it("收起之後同一批重畫不會再出現；批變空也不出錯", async () => {
    const first = [g(1)];
    const { host, rerender } = await mount(first);
    await act(async () => {
      host.querySelector("button")!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await rerender(first);
    expect(host.querySelector(".gate-tip")).toBeNull();
    await rerender([]);
    expect(host.querySelector(".gate-tip")).toBeNull();
  });
});

describe("GateTip 的 onDismiss", () => {
  const click = async (host: HTMLElement): Promise<void> => {
    await act(async () => {
      [...host.querySelectorAll("button")].find((b) => b.textContent === "知道了")!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
  };
  const open = async (batch: PendingGate[], onDismiss?: (b: PendingGate[]) => void): Promise<HTMLElement> => {
    const host = document.createElement("div");
    document.body.append(host);
    await act(async () => {
      createTestRoot(host).render(
        <Providers forceColorScheme="light">
          <GateTip batch={batch} permission="granted" {...(onDismiss === undefined ? {} : { onDismiss })} />
        </Providers>,
      );
    });
    return host;
  };

  it("給了 onDismiss：按一次呼叫一次，帶那一批，提示照樣收起", async () => {
    const fn = vi.fn();
    const batch = [g(1), g(2)];
    const host = await open(batch, fn);
    await click(host);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn.mock.calls[0]![0]).toBe(batch);
    expect(host.querySelector(".gate-tip")).toBeNull();
  });

  it("沒給 onDismiss：行為與現在一樣", async () => {
    const host = await open([g(1)]);
    await click(host);
    expect(host.querySelector(".gate-tip")).toBeNull();
  });
});

describe("GateTip 不含聲音與動畫", () => {
  it("元件原始碼沒有 audio、animation、fetch、localStorage", () => {
    const src = readFileSync(join(import.meta.dirname, "GateTip.tsx"), "utf8");
    expect(src).not.toMatch(/audio|animation|keyframes/i);
  });

  it("畫出來的東西沒有 audio 元素", async () => {
    const host = await show([g(1)]);
    expect(host.querySelector("audio")).toBeNull();
  });

  it("提示的樣式沒有 animation、@keyframes", () => {
    const css = readFileSync(join(import.meta.dirname, "../styles.css"), "utf8");
    const blocks = css.match(/\.gate-tip[^{]*\{[^}]*\}/g) ?? [];
    expect(blocks.length).toBeGreaterThan(0);
    for (const b of blocks) expect(b).not.toMatch(/animation|transition/);
    expect(css).not.toMatch(/@keyframes\s+gate-tip/);
  });
});

describe("src/web/notify/ 的邊界", () => {
  it("沒有 fetch、localStorage、sessionStorage", () => {
    const dir = import.meta.dirname;
    for (const f of ["title.ts", "desktop.ts", "GateTip.tsx"]) {
      const src = readFileSync(join(dir, f), "utf8");
      expect(src, f).not.toMatch(/\bfetch\b|localStorage|sessionStorage/);
    }
  });
});
