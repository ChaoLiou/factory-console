// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { useClock } from "./clock.ts";

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

let perf = 0;
let root: Root | null = null;
let host: HTMLElement | null = null;
let seen = "";

beforeEach(() => {
  perf = 0;
  vi.useFakeTimers();
  vi.spyOn(performance, "now").mockImplementation(() => perf);
});

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function Probe(p: { speed: number }): ReactNode {
  seen = useClock("2026-01-01T00:00:00.000Z", true, p.speed);
  return null;
}

describe("useClock 的速度在 ready 之後才定", () => {
  it("先用 1 建好、之後變 60：之後過 60 秒，多 3600 秒", () => {
    host = document.createElement("div");
    root = createRoot(host);
    act(() => root!.render(<Probe speed={1} />));
    act(() => root!.render(<Probe speed={60} />));
    perf = 60_000;
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(seen).toBe("2026-01-01T01:00:00.000Z");
  });

  it("速度一直是 1：過 60 秒，多 60 秒", () => {
    host = document.createElement("div");
    root = createRoot(host);
    act(() => root!.render(<Probe speed={1} />));
    perf = 60_000;
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(seen).toBe("2026-01-01T00:01:00.000Z");
  });
});
