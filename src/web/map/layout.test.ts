import { describe, expect, it } from "vitest";
import type { Box } from "../../shared/model.ts";
import { BANDS, cellOf, CELLS, toggleExpanded, weightOf } from "./layout.ts";

const ALL: Box[] = [
  "畫面稿", "規格關卡", "審查關卡", "驗證關卡",
  "入口", "分辨", "規格", "實作", "審查", "驗證", "上線", "監控",
  "待補充", "待裁決", "不處理", "異常",
];

describe("產線圖的版面：三條帶", () => {
  it("三條帶", () => {
    expect(BANDS.map((b) => b.row)).toEqual(["top", "mid", "bottom"]);
  });

  it("每一個 Box 恰好有一格", () => {
    expect(CELLS.map((c) => c.box).sort()).toEqual([...ALL].sort());
    for (const b of ALL) expect(CELLS.filter((c) => c.box === b)).toHaveLength(1);
  });

  it("格子不再記欄位與跨欄", () => {
    for (const c of CELLS) {
      expect("col" in c, c.box).toBe(false);
      expect("span" in c, c.box).toBe(false);
    }
  });

  it("每一框最多列 3 張，「不處理」是 0", () => {
    expect(cellOf("實作").cap).toBe(3);
    expect(cellOf("不處理").cap).toBe(0);
    for (const c of CELLS) {
      expect(c.cap, c.box).toBeLessThanOrEqual(3);
      if (c.box !== "不處理") expect(c.cap, c.box).toBe(3);
    }
  });
});

describe("weightOf", () => {
  it("沒單是 0、一筆是 1、六筆是 6、七筆以上封頂 6", () => {
    expect(weightOf(0, false)).toBe(0);
    expect(weightOf(1, false)).toBe(1);
    expect(weightOf(6, false)).toBe(6);
    expect(weightOf(7, false)).toBe(6);
    expect(weightOf(30, false)).toBe(6);
  });

  it("展開是 7，比任何未展開的框大", () => {
    expect(weightOf(1, true)).toBe(7);
    expect(weightOf(30, true)).toBe(7);
    expect(weightOf(30, true)).toBeGreaterThan(weightOf(30, false));
  });
});

describe("toggleExpanded", () => {
  it("不在就加、在就拿掉", () => {
    const a = toggleExpanded(new Set<Box>(), "入口");
    expect(a.has("入口")).toBe(true);
    expect(toggleExpanded(a, "入口").has("入口")).toBe(false);
  });

  it("不改傳進去的集合，可以同時展開兩框", () => {
    const base: ReadonlySet<Box> = new Set<Box>(["入口"]);
    const next = toggleExpanded(base, "實作");
    expect([...base]).toEqual(["入口"]);
    expect([...next].sort()).toEqual(["入口", "實作"].sort());
  });
});
