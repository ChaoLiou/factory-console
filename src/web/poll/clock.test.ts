import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ageOf } from "../state/AgeBadge.tsx";
import { formatClock } from "../time.ts";
import { createClock } from "./clock.ts";

// 把 Date 換成「讀現在」就丟例外的。帶參數的 new Date(x) 與 Date.parse 照常，因為它們不讀時鐘。
const RealDate = Date;
beforeEach(() => {
  class NoNow extends RealDate {
    constructor(...a: unknown[]) {
      if (a.length === 0) throw new Error("讀了 new Date()");
      super(...(a as [number]));
    }
    static override now(): number {
      throw new Error("讀了 Date.now()");
    }
  }
  vi.stubGlobal("Date", NoNow);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("自己算的現在", () => {
  it("過 60 秒，算出的時間多 60 秒", () => {
    const c = createClock(1);
    c.sync("2026-01-01T00:00:00.000Z", 1000);
    expect(c.read(1000)).toBe("2026-01-01T00:00:00.000Z");
    expect(c.read(61_000)).toBe("2026-01-01T00:01:00.000Z");
  });

  it("seed-speed=60：過 60 秒，多 3600 秒", () => {
    const c = createClock(60);
    c.sync("2026-01-01T00:00:00.000Z", 0);
    expect(c.read(60_000)).toBe("2026-01-01T01:00:00.000Z");
  });

  it("新的 now 比算出來的小：不倒退", () => {
    const c = createClock(1);
    c.sync("2026-01-01T00:00:00.000Z", 0);
    c.sync("2026-01-01T00:00:00.000Z", 30_000);
    expect(c.read(30_000)).toBe("2026-01-01T00:00:30.000Z");
  });

  it("新的 now 比算出來的大：對齊", () => {
    const c = createClock(1);
    c.sync("2026-01-01T00:00:00.000Z", 0);
    c.sync("2026-01-01T00:05:00.000Z", 30_000);
    expect(c.read(30_000)).toBe("2026-01-01T00:05:00.000Z");
  });

  it("now 是壞字串：不更新", () => {
    const c = createClock(1);
    expect(c.read(0)).toBeNull();
    c.sync("不是時間", 0);
    expect(c.read(10)).toBeNull();
    c.sync("2026-01-01T00:00:00.000Z", 0);
    c.sync("壞掉", 10_000);
    expect(c.read(10_000)).toBe("2026-01-01T00:00:10.000Z");
  });

  it("3 小時 59 分 50 秒的一筆，過 10 秒從灰變橘；一天前 10 秒從橘變深", () => {
    const c = createClock(1);
    c.sync("2026-01-01T00:00:00.000Z", 0);
    const since4 = "2025-12-31T20:00:10.000Z"; // 在 now 之前 3:59:50
    expect(ageOf(c.read(0)!, since4).tone).toBe("gray");
    expect(ageOf(c.read(10_000)!, since4).tone).toBe("orange");
    const sinceDay = "2025-12-31T00:00:10.000Z"; // 在 now 之前 23:59:50
    expect(ageOf(c.read(0)!, sinceDay).tone).toBe("orange");
    expect(ageOf(c.read(10_000)!, sinceDay).tone).toBe("dark");
  });
});

describe("formatClock", () => {
  it("只有時與分，UTC", () => {
    expect(formatClock("2026-01-01T03:20:45.000Z")).toBe("03:20 UTC");
  });
  it("讀不懂就原字", () => {
    expect(formatClock("壞")).toBe("壞");
  });
});
