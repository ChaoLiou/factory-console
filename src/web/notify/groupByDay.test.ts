import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { dayKey, dayLabel } from "./groupByDay.ts";

describe("dayKey", () => {
  it("UTC 時區回 YYYY-MM-DD", () => {
    expect(dayKey("2026-12-10T23:59:59.000Z", "UTC")).toBe("2026-12-10");
  });
  it("跨午夜的兩筆分在兩組", () => {
    expect(dayKey("2026-12-10T23:59:59.000Z", "UTC")).not.toBe(dayKey("2026-12-11T00:00:00.000Z", "UTC"));
  });
  it("看的是指定時區的本地日", () => {
    expect(dayKey("2026-12-10T20:00:00.000Z", "Asia/Taipei")).toBe("2026-12-11");
  });
  it("不給時區用執行環境的本地時間，格式不變", () => {
    expect(dayKey("2026-12-10T12:00:00.000Z")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("dayLabel", () => {
  it("今天、昨天、更早", () => {
    expect(dayLabel("2026-12-11", "2026-12-11")).toBe("今天");
    expect(dayLabel("2026-12-10", "2026-12-11")).toBe("昨天");
    expect(dayLabel("2026-12-09", "2026-12-11")).toBe("12 月 9 日");
  });
  it("跨月跨年的昨天", () => {
    expect(dayLabel("2026-11-30", "2026-12-01")).toBe("昨天");
    expect(dayLabel("2025-12-31", "2026-01-01")).toBe("昨天");
  });
  it("更早的月份不補零", () => {
    expect(dayLabel("2026-01-05", "2026-12-11")).toBe("1 月 5 日");
  });
});

describe("原始碼", () => {
  it("沒有 Date.now() 與無參數 new Date()", () => {
    const src = readFileSync(join(import.meta.dirname, "groupByDay.ts"), "utf8");
    expect(src).not.toMatch(/Date\.now\(/);
    expect(src).not.toMatch(/new Date\(\s*\)/);
  });
});
