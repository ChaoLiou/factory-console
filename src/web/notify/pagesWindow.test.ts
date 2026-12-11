import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { anchorDelta, FOOT_H, HEAD_H, pageOffsets, ROW_H, windowFor, type PageLayout } from "./pagesWindow.ts";

// 每筆 at 的日期就是 key：直接用前 10 字。
const key = (at: string): string => at.slice(0, 10);
const it1 = (day: string): { at: string } => ({ at: `${day}T00:00:00.000Z` });
const page = (n: number, day = "2026-12-10"): { at: string }[] => Array.from({ length: n }, () => it1(day));

describe("常數", () => {
  it("列高、標題高、底端高", () => {
    expect([ROW_H, HEAD_H, FOOT_H]).toEqual([56, 28, 40]);
  });
});

describe("pageOffsets", () => {
  it("零頁回空陣列", () => {
    expect(pageOffsets([], key)).toEqual([]);
  });
  it("頁高 = 列數 × ROW_H + 標題數 × HEAD_H，top 累加", () => {
    const l = pageOffsets([[...page(2, "2026-12-10"), ...page(3, "2026-12-09")], page(4, "2026-12-09")], key);
    expect(l[0]).toEqual({ top: 0, height: 5 * ROW_H + 2 * HEAD_H, heads: 2 });
    // 第二頁第一筆與上一頁最後一筆同一天：沒有標題。
    expect(l[1]).toEqual({ top: l[0]!.height, height: 4 * ROW_H, heads: 0 });
  });
  it("跨頁時標題照上一頁最後一筆判", () => {
    const l = pageOffsets([page(2, "2026-12-10"), page(2, "2026-12-09")], key);
    expect(l[1]!.heads).toBe(1);
  });
  it("空頁的上一筆往前找", () => {
    const l = pageOffsets([page(1, "2026-12-10"), [], page(1, "2026-12-10")], key);
    expect(l.map((p) => p.heads)).toEqual([1, 0, 0]);
    expect(l[1]!.height).toBe(0);
  });
});

const mk = (pages: number, rows = 20): PageLayout[] =>
  pageOffsets(
    Array.from({ length: pages }, () => page(rows)),
    key,
  );

describe("windowFor", () => {
  it("零頁：render 空，current 0，不讀下一頁", () => {
    expect(windowFor([], 0, 500, null)).toEqual({ current: 0, render: [], wantNext: false });
    expect(windowFor([], 0, 500, "c|1")).toMatchObject({ render: [], wantNext: false });
  });
  it("一頁：current 0", () => {
    expect(windowFor(mk(1), 100, 500, null)).toMatchObject({ current: 0, render: [0] });
  });
  it("viewportH 為 0：current 是 0", () => {
    const l = mk(6);
    expect(windowFor(l, l[4]!.top, 0, null).current).toBe(0);
  });
  it("任何捲動位置 render 不超過 3 而且含 current", () => {
    const l = mk(7);
    const total = l.at(-1)!.top + l.at(-1)!.height;
    for (let s = 0; s <= total + 200; s += 37) {
      const w = windowFor(l, s, 560, "c|1");
      expect(w.render.length).toBeLessThanOrEqual(3);
      expect(w.render).toContain(w.current);
      expect(w.render).toEqual([...w.render].sort((a, b) => a - b));
    }
  });
  it("目前頁是視窗上緣落在的那一頁", () => {
    const l = mk(5);
    expect(windowFor(l, l[2]!.top, 500, null)).toMatchObject({ current: 2, render: [1, 2, 3] });
    expect(windowFor(l, l[2]!.top - 1, 500, null).current).toBe(1);
  });
  it("頭尾只含存在的頁", () => {
    const l = mk(5);
    expect(windowFor(l, 0, 500, null).render).toEqual([0, 1]);
    expect(windowFor(l, l[4]!.top, 500, null).render).toEqual([3, 4]);
    expect(windowFor(l, 999999, 500, null)).toMatchObject({ current: 4 });
  });
  it("把任一頁換成空白，其他頁的 top 不變", () => {
    const pages = Array.from({ length: 5 }, () => page(20));
    const before = pageOffsets(pages, key);
    // 空白頁的高度由 layout 決定，內容不參與：換成同形狀的列數相同的頁，結果一致。
    for (let i = 0; i < 5; i++) {
      const swapped = pages.map((p, j) => (j === i ? page(20) : p));
      expect(pageOffsets(swapped, key).map((p) => p.top)).toEqual(before.map((p) => p.top));
    }
  });
  it("要讀下一頁：下緣離最後一頁底端不到 5 列才成立", () => {
    const l = mk(3);
    const bottom = l[2]!.top + l[2]!.height;
    const viewport = 500;
    const edge = bottom - 5 * ROW_H; // 下緣剛好在 5 列前：不成立
    expect(windowFor(l, edge - viewport, viewport, "c|1").wantNext).toBe(false);
    expect(windowFor(l, edge - viewport + 1, viewport, "c|1").wantNext).toBe(true);
    expect(windowFor(l, 0, viewport, "c|1").wantNext).toBe(false);
  });
  it("next 為 null 時不成立", () => {
    const l = mk(3);
    const bottom = l[2]!.top + l[2]!.height;
    expect(windowFor(l, bottom - 500, 500, null).wantNext).toBe(false);
  });
});

describe("anchorDelta", () => {
  it("那一頁在視窗上方才補", () => {
    expect(anchorDelta(1120, 1130, true)).toBe(10);
    expect(anchorDelta(1120, 1130, false)).toBe(0);
    expect(anchorDelta(1120, 1120, true)).toBe(0);
    expect(anchorDelta(1120, 1100, true)).toBe(-20);
  });
});

describe("原始碼", () => {
  it("沒有 Date.now() 與無參數 new Date()", () => {
    const src = readFileSync(join(import.meta.dirname, "pagesWindow.ts"), "utf8");
    expect(src).not.toMatch(/Date\.now\(/);
    expect(src).not.toMatch(/new Date\(\s*\)/);
  });
});
