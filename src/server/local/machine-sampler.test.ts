import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMachineSampler, readMemory } from "./machine-sampler.ts";

type Times = { idle: number; total: number };

// 假的 cpus：依序吐出累計時間。一核就夠。
function fakeCpus(steps: (Times | Error)[]) {
  let i = 0;
  const fn = vi.fn(() => {
    const s = steps[Math.min(i, steps.length - 1)]!;
    i++;
    if (s instanceof Error) throw s;
    return [{ times: { user: s.total - s.idle, nice: 0, sys: 0, idle: s.idle, irq: 0 } }];
  });
  return fn;
}

// 每一次多 100 total、idle 多 `idleStep`
function ramp(n: number, idleStep: number): Times[] {
  return Array.from({ length: n }, (_, k) => ({ idle: k * idleStep, total: k * 100 }));
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("createMachineSampler", () => {
  it("第一次取樣只存基準，不產生一筆", () => {
    const cpus = fakeCpus(ramp(10, 25));
    const s = createMachineSampler({ cpus });
    s.start();
    expect(cpus).toHaveBeenCalledTimes(1);
    expect(s.snapshot()).toEqual({ now: null, avg: null, minutes: 0 });
    s.stop();
  });

  it("一筆等於 1 − Δidle / Δtotal（百分比）", () => {
    const s = createMachineSampler({ cpus: fakeCpus(ramp(10, 25)) });
    s.start();
    vi.advanceTimersByTime(10_000);
    expect(s.snapshot().now).toBe(75);
    s.stop();
  });

  it("夾在 0 到 100", () => {
    const s = createMachineSampler({
      cpus: fakeCpus([
        { idle: 0, total: 0 },
        { idle: 200, total: 100 },
      ]),
    });
    s.start();
    vi.advanceTimersByTime(10_000);
    expect(s.snapshot().now).toBe(0);
    s.stop();
  });

  it("第 31 筆進來時最舊的被丟掉", () => {
    // 第 1 筆忙碌 0%（idle 全部），其後每筆忙碌 100%
    const steps: Times[] = [{ idle: 0, total: 0 }, { idle: 100, total: 100 }];
    for (let k = 2; k <= 40; k++) steps.push({ idle: 100, total: k * 100 });
    const s = createMachineSampler({ cpus: fakeCpus(steps) });
    s.start();
    vi.advanceTimersByTime(10_000 * 30);
    // 30 筆：1 筆 0 加 29 筆 100 → avg 96.67，四捨五入 97
    expect(s.snapshot().avg).toBe(97);
    vi.advanceTimersByTime(10_000);
    // 第 31 筆進來，0 那一筆被丟掉 → 全 100
    expect(s.snapshot().avg).toBe(100);
    s.stop();
  });

  it("cpus() 丟錯：緩衝筆數不變、基準不動", () => {
    const s = createMachineSampler({
      cpus: fakeCpus([
        { idle: 0, total: 0 },
        new Error("boom"),
        { idle: 25, total: 100 },
      ]),
    });
    s.start();
    vi.advanceTimersByTime(10_000);
    expect(s.snapshot().now).toBeNull();
    vi.advanceTimersByTime(10_000);
    // 基準仍是第一次：Δidle 25 / Δtotal 100
    expect(s.snapshot().now).toBe(75);
    s.stop();
  });

  it("Δtotal ≤ 0：略過，基準不動", () => {
    const s = createMachineSampler({
      cpus: fakeCpus([
        { idle: 0, total: 100 },
        { idle: 0, total: 100 },
        { idle: 50, total: 200 },
      ]),
    });
    s.start();
    vi.advanceTimersByTime(10_000);
    expect(s.snapshot().now).toBeNull();
    vi.advanceTimersByTime(10_000);
    expect(s.snapshot().now).toBe(50);
    s.stop();
  });

  it("少於 6 筆 avg 是 null；6 筆以上有值；minutes 是 floor(筆數×10/60)，最多 5", () => {
    const s = createMachineSampler({ cpus: fakeCpus(ramp(60, 50)) });
    s.start();
    vi.advanceTimersByTime(10_000 * 5);
    expect(s.snapshot()).toEqual({ now: 50, avg: null, minutes: 0 });
    vi.advanceTimersByTime(10_000);
    expect(s.snapshot()).toEqual({ now: 50, avg: 50, minutes: 1 });
    vi.advanceTimersByTime(10_000 * 6);
    expect(s.snapshot().minutes).toBe(2);
    vi.advanceTimersByTime(10_000 * 24);
    expect(s.snapshot().minutes).toBe(5);
    s.stop();
  });

  it("start 重複呼叫只有一個計時器", () => {
    const cpus = fakeCpus(ramp(20, 50));
    const s = createMachineSampler({ cpus });
    s.start();
    s.start();
    expect(cpus).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(10_000);
    expect(cpus).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(1);
    s.stop();
  });

  it("stop 之後不再取樣，緩衝留著", () => {
    const cpus = fakeCpus(ramp(20, 50));
    const s = createMachineSampler({ cpus });
    s.start();
    vi.advanceTimersByTime(10_000);
    s.stop();
    const calls = cpus.mock.calls.length;
    vi.advanceTimersByTime(60_000);
    expect(cpus).toHaveBeenCalledTimes(calls);
    expect(s.snapshot().now).toBe(50);
  });

  it("snapshot() 不呼叫 cpus", () => {
    const cpus = fakeCpus(ramp(20, 50));
    const s = createMachineSampler({ cpus });
    s.snapshot();
    expect(cpus).not.toHaveBeenCalled();
  });

  it("計時器 unref", () => {
    const s = createMachineSampler({ cpus: fakeCpus(ramp(5, 50)) });
    s.start();
    // fake timers 的計時器物件有 unref；沒有 unref 的話 hasRef 為真
    const spy = vi.spyOn(globalThis, "setInterval");
    s.stop();
    const s2 = createMachineSampler({ cpus: fakeCpus(ramp(5, 50)) });
    s2.start();
    const ret = spy.mock.results[0]?.value as { hasRef?: () => boolean } | undefined;
    expect(ret?.hasRef?.()).toBe(false);
    s2.stop();
  });
});

describe("readMemory", () => {
  const GB = 1024 ** 3;

  it("used = total − free，百分比整數，GB 一位小數", () => {
    const r = readMemory({ total: () => 8 * GB, free: () => 3.5 * GB });
    expect(r).toEqual({ percent: 56, used_gb: 4.5, total_gb: 8 });
  });

  it("百分比四捨五入", () => {
    // 4.1 / 7.8 = 52.56 → 53
    const r = readMemory({ total: () => 7.8 * GB, free: () => 3.7 * GB });
    expect(r.percent).toBe(53);
    expect(r.used_gb).toBe(4.1);
    expect(r.total_gb).toBe(7.8);
  });

  it("total 為 0 丟錯", () => {
    expect(() => readMemory({ total: () => 0, free: () => 0 })).toThrow();
  });

  it("free > total 丟錯", () => {
    expect(() => readMemory({ total: () => GB, free: () => 2 * GB })).toThrow();
  });
});
