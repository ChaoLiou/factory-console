// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UsageResponse } from "../../shared/model.ts";
import { useUsage, USAGE_INTERVAL_MS, type UsageState } from "./useUsage.ts";

const body = { cooldown: { ok: true, minutes_left: 0 } } as unknown as UsageResponse;

beforeEach(() => {
  vi.useFakeTimers();
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(() => {
  vi.useRealTimers();
});

function setup(results: (UsageResponse | null)[] = [body]) {
  const signals: AbortSignal[] = [];
  let calls = 0;
  const fetcher = vi.fn((opts?: { signal?: AbortSignal }) => {
    if (opts?.signal) signals.push(opts.signal);
    const r = results[Math.min(calls, results.length - 1)] ?? null;
    calls++;
    return Promise.resolve(r);
  });
  let latest: UsageState | null = null;
  function Probe({ open }: { open: boolean }) {
    latest = useUsage(open, fetcher as never);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  const render = (open: boolean) => act(async () => root.render(createElement(Probe, { open })));
  return { fetcher, signals, render, root, latest: () => latest! };
}

describe("useUsage：選單開著才讀", () => {
  it("間隔是 10 秒", () => {
    expect(USAGE_INTERVAL_MS).toBe(10_000);
  });
  it("收起 60 秒讀 0 次", async () => {
    const t = setup();
    await t.render(false);
    await act(async () => void vi.advanceTimersByTime(60_000));
    expect(t.fetcher).toHaveBeenCalledTimes(0);
    await act(async () => t.root.unmount());
  });
  it("開啟立刻讀一次，開著 60 秒不超過 7 次", async () => {
    const t = setup();
    await t.render(true);
    expect(t.fetcher).toHaveBeenCalledTimes(1);
    expect(t.latest().usage).toBe(body);
    await act(async () => void vi.advanceTimersByTime(60_000));
    expect(t.fetcher.mock.calls.length).toBeLessThanOrEqual(7);
    expect(t.fetcher.mock.calls.length).toBe(7);
    await act(async () => t.root.unmount());
  });
  it("收起時 abort 並停計時器", async () => {
    const t = setup();
    await t.render(true);
    const sig = t.signals[t.signals.length - 1]!;
    await t.render(false);
    expect(sig.aborted).toBe(true);
    const n = t.fetcher.mock.calls.length;
    await act(async () => void vi.advanceTimersByTime(60_000));
    expect(t.fetcher.mock.calls.length).toBe(n);
    await act(async () => t.root.unmount());
  });
  it("再開又立刻讀一次", async () => {
    const t = setup();
    await t.render(true);
    await t.render(false);
    await t.render(true);
    expect(t.fetcher).toHaveBeenCalledTimes(2);
    await act(async () => t.root.unmount());
  });
  it("失敗保留上一次的資料並標 stale", async () => {
    const t = setup([body, null]);
    await t.render(true);
    await act(async () => void vi.advanceTimersByTime(USAGE_INTERVAL_MS));
    expect(t.latest().usage).toBe(body);
    expect(t.latest().stale).toBe(true);
    await act(async () => t.root.unmount());
  });
});
