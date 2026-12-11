// @vitest-environment jsdom
import { act } from "react";
import type { Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanupTestRoots, createTestRoot } from "../testRoots.ts";
import { CAROUSEL_MS, type Carousel, useCarousel } from "./useCarousel.ts";

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  const left = cleanupTestRoots();
  vi.useRealTimers();
  expect(left, "測試結束時還有沒清掉的計時器").toBe(0);
  document.body.innerHTML = "";
});

let api: Carousel;
function Probe({ numbers, reduced }: { numbers: number[]; reduced: boolean }): null {
  api = useCarousel(numbers, reduced);
  return null;
}

async function mount(numbers: number[], reduced = false): Promise<Root> {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createTestRoot(host);
  await act(async () => {
    root.render(<Probe numbers={numbers} reduced={reduced} />);
  });
  return root;
}
async function rerender(root: Root, numbers: number[], reduced = false): Promise<void> {
  await act(async () => {
    root.render(<Probe numbers={numbers} reduced={reduced} />);
  });
}
async function tick(ms: number): Promise<void> {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
}

describe("useCarousel", () => {
  it("間隔是 4000 毫秒", () => {
    expect(CAROUSEL_MS).toBe(4000);
  });

  it("七筆：第一筆位置依序 0、2、4、6，再回 0；span 最後是 1", async () => {
    await mount([1, 2, 3, 4, 5, 6, 7]);
    expect(api.index).toBe(0);
    expect(api.span).toBe(2);
    await tick(3999);
    expect(api.index).toBe(0);
    await tick(1);
    expect(api.index).toBe(2);
    await tick(4000);
    expect(api.index).toBe(4);
    await tick(4000);
    expect(api.index).toBe(6);
    expect(api.span).toBe(1);
    await tick(4000);
    expect(api.index).toBe(0);
    expect(api.span).toBe(2);
  });

  it("三筆：0、2、回 0；span 2、1、2", async () => {
    await mount([1, 2, 3]);
    expect(api.span).toBe(2);
    await tick(4000);
    expect(api.index).toBe(2);
    expect(api.span).toBe(1);
    await tick(4000);
    expect(api.index).toBe(0);
  });

  it("兩筆、一筆或零筆：不計時，span 是筆數", async () => {
    await mount([1, 2]);
    await tick(20_000);
    expect(api.index).toBe(0);
    expect(api.span).toBe(2);
    expect(vi.getTimerCount()).toBe(0);
    await mount([1]);
    await tick(20_000);
    expect(api.index).toBe(0);
    expect(api.span).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
    await mount([]);
    await tick(20_000);
    expect(api.index).toBe(0);
    expect(api.span).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("pause() 後不前進；resume() 後從目前這一組重新計 4000 毫秒", async () => {
    await mount([1, 2, 3, 4]);
    await tick(3000);
    await act(async () => {
      api.pause();
    });
    await tick(20_000);
    expect(api.index).toBe(0);
    await act(async () => {
      api.resume();
    });
    await tick(3999);
    expect(api.index).toBe(0);
    await tick(1);
    expect(api.index).toBe(2);
  });

  it("減少動態效果：不計時、索引為 0、next() 仍一次進兩格", async () => {
    await mount([1, 2, 3, 4, 5], true);
    await tick(20_000);
    expect(api.index).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    await act(async () => {
      api.next();
    });
    expect(api.index).toBe(2);
    await act(async () => {
      api.next();
    });
    expect(api.index).toBe(4);
    await act(async () => {
      api.next();
    });
    expect(api.index).toBe(0);
  });

  it("項目陣列換成新陣列但編號相同：索引不變，計時不重來", async () => {
    const root = await mount([1, 2, 3, 4, 5]);
    await tick(4000);
    expect(api.index).toBe(2);
    await tick(3000);
    await rerender(root, [1, 2, 3, 4, 5]);
    await tick(1000);
    expect(api.index).toBe(4);
  });

  it("第一筆的位置變了：索引跟著編號走，不跳回第一組", async () => {
    const root = await mount([1, 2, 3, 4, 5]);
    await tick(4000);
    expect(api.index).toBe(2);
    await rerender(root, [9, 2, 3, 4, 5]);
    expect(api.index).toBe(2);
    await rerender(root, [9, 1, 2, 5, 3, 4]);
    expect(api.index).toBe(4);
  });

  it("第一筆的編號不在新陣列：索引夾回範圍", async () => {
    const root = await mount([1, 2, 3, 4, 5]);
    await tick(4000);
    await tick(4000);
    expect(api.index).toBe(4);
    await rerender(root, [1, 2, 3]);
    expect(api.index).toBe(2);
    await rerender(root, [1, 2]);
    expect(api.index).toBe(0);
    await rerender(root, []);
    expect(api.index).toBe(0);
  });

  it("變成一筆時清掉計時器", async () => {
    const root = await mount([1, 2, 3]);
    expect(vi.getTimerCount()).toBe(1);
    await rerender(root, [1, 2]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("卸載後沒有殘留計時器", async () => {
    const root = await mount([1, 2, 3]);
    expect(vi.getTimerCount()).toBe(1);
    await act(async () => {
      root.unmount();
    });
    expect(vi.getTimerCount()).toBe(0);
  });
});
