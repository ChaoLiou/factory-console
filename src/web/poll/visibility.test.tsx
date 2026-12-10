// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { usePageVisible } from "./visibility.ts";

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

let root: Root | null = null;
let host: HTMLElement | null = null;
let seen: boolean[] = [];

function Probe(): ReactNode {
  seen.push(usePageVisible());
  return null;
}

export function setVisibility(state: string | undefined): void {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  seen = [];
  delete (document as unknown as { visibilityState?: unknown }).visibilityState;
  vi.restoreAllMocks();
});

async function mount(): Promise<void> {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(<Probe />);
  });
}

describe("usePageVisible", () => {
  it("初值照 visibilityState：visible 為 true", async () => {
    setVisibility("visible");
    await mount();
    expect(seen.at(-1)).toBe(true);
  });

  it("初值照 visibilityState：hidden 為 false", async () => {
    setVisibility("hidden");
    await mount();
    expect(seen.at(-1)).toBe(false);
  });

  it("visibilitychange 之後回傳值跟著變", async () => {
    setVisibility("visible");
    await mount();
    setVisibility("hidden");
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(seen.at(-1)).toBe(false);
    setVisibility("visible");
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(seen.at(-1)).toBe(true);
  });

  it("沒有 visibilityState 的環境回 true，而且沒有掛監聽", async () => {
    setVisibility(undefined);
    const add = vi.spyOn(document, "addEventListener");
    await mount();
    expect(seen.at(-1)).toBe(true);
    expect(add.mock.calls.filter(([type]) => type === "visibilitychange")).toHaveLength(0);
  });

  it("卸載時拿掉監聽", async () => {
    setVisibility("visible");
    const remove = vi.spyOn(document, "removeEventListener");
    await mount();
    act(() => root?.unmount());
    root = null;
    expect(remove.mock.calls.filter(([type]) => type === "visibilitychange")).toHaveLength(1);
  });
});
