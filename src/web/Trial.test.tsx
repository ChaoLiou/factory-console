// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanupTestRoots, createTestRoot } from "./testRoots.ts";
import { Providers } from "./Providers.tsx";
import { Trial } from "./Trial.tsx";

// jsdom 沒有 matchMedia（Mantine 要用），React Flow 量不到尺寸（要 ResizeObserver）。各補一個不做事的。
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
});

async function renderTrial(scheme: "light" | "dark"): Promise<void> {
  const host = document.createElement("div");
  document.body.append(host);
  await act(async () => {
    createTestRoot(host).render(
      <Providers forceColorScheme={scheme}>
        <Trial />
      </Providers>,
    );
  });
}

describe("試跑頁：執行時不插 <style>（R2.3、R6.11）", () => {
  for (const scheme of ["light", "dark"] as const) {
    it(`${scheme}：畫出 Mantine 與 React Flow，document 裡沒有任何 <style> 元素`, async () => {
      await renderTrial(scheme);
      // 兩個元件真的畫出來了，不是空頁面讓測試白過。
      expect(document.querySelector("[data-trial-mantine]")).not.toBeNull();
      expect(document.querySelector(".react-flow")).not.toBeNull();
      expect(document.documentElement.getAttribute("data-mantine-color-scheme")).toBe(scheme);
      expect(document.querySelectorAll("style")).toHaveLength(0);
    });
  }
});
