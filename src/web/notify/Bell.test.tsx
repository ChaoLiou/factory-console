// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { SkippedEntry } from "../../shared/skipped.ts";
import { Providers } from "../Providers.tsx";
import { cleanupTestRoots, createTestRoot } from "../testRoots.ts";
import { Bell } from "./Bell.tsx";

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
  testRoot = null;
  localStorage.clear();
});

const entry = (n: number, over: Partial<SkippedEntry> = {}): SkippedEntry => ({
  number: n,
  title: `標題 ${n}`,
  gate: "審查關卡",
  reason: "被新的取代",
  at: "2026-12-09T03:07:45.000Z",
  ...over,
});

let testRoot: ReturnType<typeof createTestRoot> | null = null;

async function render(skipped: readonly SkippedEntry[], badge?: boolean): Promise<void> {
  if (testRoot === null) {
    const host = document.createElement("div");
    document.body.append(host);
    testRoot = createTestRoot(host);
  }
  const root = testRoot;
  await act(async () => {
    root.render(
      <Providers>
        <Bell skipped={skipped} {...(badge === undefined ? {} : { badge })} />
        <p id="outside">外面</p>
      </Providers>,
    );
  });
}

const dot = (): HTMLElement | null => document.querySelector<HTMLElement>(".bell-dot");

const trigger = (): HTMLButtonElement => document.querySelector<HTMLButtonElement>('button[aria-label="跳過的通知"]')!;
const dropdown = (): HTMLElement | null => document.querySelector<HTMLElement>(".bell-list");
const open = async (): Promise<void> => {
  await act(async () => trigger().click());
};

describe("Bell", () => {
  it("按鈕的無障礙屬性；沒有數字、沒有紅點", async () => {
    await render([entry(1), entry(2)]);
    expect(trigger().getAttribute("aria-haspopup")).toBe("true");
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
    expect(trigger().textContent).toBe("");
    expect(trigger().querySelector("svg[aria-hidden='true']")).not.toBeNull();
    expect(document.querySelector(".bell-dot, .bell-count, .bell-badge")).toBeNull();
  });

  it("空陣列時下拉寫「沒有跳過的通知」", async () => {
    await render([]);
    expect(dropdown()).toBeNull();
    await open();
    expect(dropdown()?.textContent).toContain("沒有跳過的通知");
  });

  it("一筆時五個欄位都在，編號連結是 #/task/<編號>", async () => {
    await render([entry(42, { title: "修好它", gate: "驗證關卡", reason: "按了知道了" })]);
    await open();
    const a = dropdown()!.querySelector("a")!;
    expect(a.getAttribute("href")).toBe("#/task/42");
    expect(a.textContent).toBe("#42");
    const text = dropdown()!.textContent ?? "";
    expect(text).toContain("修好它");
    expect(text).toContain("驗證關卡");
    expect(text).toContain("按了知道了");
    expect(text).toContain("12/09 03:07");
  });

  it("空標題寫「（沒有標題）」", async () => {
    await render([entry(5, { title: "" })]);
    await open();
    expect(dropdown()!.textContent).toContain("（沒有標題）");
  });

  it("時間畫成 MM/DD HH:mm，取 UTC 欄位，那一格有 bell-time", async () => {
    await render([entry(1, { at: "2026-01-02T23:59:00.000Z" })]);
    await open();
    expect(dropdown()!.querySelector(".bell-time")?.textContent).toBe("01/02 23:59");
  });

  it("按鈴鐺開、再按收；aria-expanded 隨之變", async () => {
    await render([entry(1)]);
    await open();
    expect(trigger().getAttribute("aria-expanded")).toBe("true");
    expect(dropdown()).not.toBeNull();
    await open();
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
    expect(dropdown()).toBeNull();
  });

  it("按外面收起（mousedown 與 touchstart）", async () => {
    await render([entry(1)]);
    await open();
    await act(async () => {
      document.getElementById("outside")!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    expect(dropdown()).toBeNull();
    await open();
    await act(async () => {
      document.getElementById("outside")!.dispatchEvent(new Event("touchstart", { bubbles: true }));
    });
    expect(dropdown()).toBeNull();
  });

  it("按下拉裡面不收起", async () => {
    await render([entry(1)]);
    await open();
    await act(async () => {
      dropdown()!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    expect(dropdown()).not.toBeNull();
  });

  it("Esc 收起，焦點回按鈕", async () => {
    await render([entry(1)]);
    await open();
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(dropdown()).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it("照 skipped 給的順序畫，不自己排", async () => {
    await render([entry(9), entry(3), entry(7)]);
    await open();
    const nums = [...dropdown()!.querySelectorAll("a")].map((a) => a.textContent);
    expect(nums).toEqual(["#9", "#3", "#7"]);
  });

  it("50 筆都畫出來", async () => {
    await render(Array.from({ length: 50 }, (_, i) => entry(i + 1)));
    await open();
    expect(dropdown()!.querySelectorAll("a")).toHaveLength(50);
  });

  it("沒給 badge：有未讀也沒有紅點，也不寫已讀時間", async () => {
    await render([entry(1)]);
    expect(dot()).toBeNull();
    expect(document.body.textContent).not.toContain("有未讀");
    await open();
    expect(localStorage.getItem("console-bell-seen")).toBeNull();
  });

  it("badge：有未讀才有紅點與隱藏文字，aria-label 不變", async () => {
    await render([entry(1)], true);
    expect(dot()).not.toBeNull();
    expect(trigger().textContent).toContain("有未讀");
    expect(trigger().getAttribute("aria-label")).toBe("跳過的通知");
  });

  it("badge：清單空沒有紅點", async () => {
    await render([], true);
    expect(dot()).toBeNull();
  });

  it("badge：打開後紅點消失，localStorage 寫最新的 at", async () => {
    await render([entry(1, { at: "2026-12-09T01:00:00.000Z" }), entry(2, { at: "2026-12-09T05:00:00.000Z" })], true);
    await open();
    expect(dot()).toBeNull();
    expect(localStorage.getItem("console-bell-seen")).toBe("2026-12-09T05:00:00.000Z");
  });

  it("badge：已讀過的重新載入沒有紅點", async () => {
    localStorage.setItem("console-bell-seen", "2026-12-09T03:07:45.000Z");
    await render([entry(1)], true);
    expect(dot()).toBeNull();
  });

  it("badge：開著時進來新的，紅點再亮；清單內容不變", async () => {
    await render([entry(1)], true);
    await open();
    expect(dot()).toBeNull();
    await render([entry(2, { at: "2026-12-10T00:00:00.000Z" }), entry(1)], true);
    expect(dot()).not.toBeNull();
    expect(dropdown()!.querySelectorAll("a")).toHaveLength(2);
  });

  it("原始碼沒有 fetch、localStorage、sessionStorage、document.cookie", () => {
    const src = readFileSync(join(import.meta.dirname, "Bell.tsx"), "utf8");
    expect(src).not.toMatch(/fetch|localStorage|sessionStorage|document\.cookie/);
  });
});

describe("styles.css 的 .bell-*", () => {
  const css = readFileSync(join(import.meta.dirname, "..", "styles.css"), "utf8");
  const rules = [...css.matchAll(/(\.bell[^{}]*)\{([^}]*)\}/g)].map((m) => ({ sel: m[1]!, body: m[2]! }));
  const all = rules.map((r) => r.body).join("\n");

  it("有 .bell-* 規則", () => {
    expect(rules.length).toBeGreaterThan(0);
  });
  it("浮著：position absolute，z-index 不低於 300", () => {
    expect(all).toContain("position: absolute");
    const z = [...all.matchAll(/z-index:\s*(\d+)/g)].map((m) => Number(m[1]));
    expect(z.length).toBeGreaterThan(0);
    for (const n of z) expect(n).toBeGreaterThanOrEqual(300);
  });
  it("長標題換行、內捲、寬度不超過螢幕", () => {
    expect(all).toContain("overflow-wrap: anywhere");
    expect(all).toMatch(/max-height:/);
    expect(all).toContain("overflow-y: auto");
    expect(all).toMatch(/width:[^;]*100vw/);
  });
  it("沒有 animation、transition", () => {
    expect(all).not.toMatch(/animation|transition/);
  });
});
