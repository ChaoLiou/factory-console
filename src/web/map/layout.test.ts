import { describe, expect, it } from "vitest";
import type { Box } from "../../shared/model.ts";
import { BANDS, COLUMNS, cellOf, CELLS } from "./layout.ts";

const ALL: Box[] = [
  "畫面分支", "規格關卡", "審查關卡", "驗證關卡",
  "入口", "分辨", "規格", "實作", "審查", "驗證", "上線", "監控",
  "補資訊", "待決定", "不做", "異常",
];

describe("產線圖的版面：三條帶、每條八欄", () => {
  it("三條帶，每條八欄", () => {
    expect(BANDS.map((b) => b.row)).toEqual(["top", "mid", "bottom"]);
    expect(COLUMNS).toBe(8);
  });

  it("每一個 Box 恰好有一格", () => {
    expect(CELLS.map((c) => c.box).sort()).toEqual([...ALL].sort());
    for (const b of ALL) expect(CELLS.filter((c) => c.box === b)).toHaveLength(1);
  });

  it("每一格落在自己那一條的八欄裡，同一條的格子彼此不重疊", () => {
    for (const c of CELLS) {
      expect(c.col, c.box).toBeGreaterThanOrEqual(1);
      expect(c.span, c.box).toBeGreaterThanOrEqual(1);
      expect(c.col + c.span - 1, c.box).toBeLessThanOrEqual(COLUMNS);
    }
    for (const a of CELLS) {
      for (const b of CELLS) {
        if (a === b || a.row !== b.row) continue;
        const apart = a.col + a.span <= b.col || b.col + b.span <= a.col;
        expect(apart, `${a.box} 與 ${b.box}`).toBe(true);
      }
    }
  });

  it("跨欄照設計稿", () => {
    const at = (b: Box): string => `${cellOf(b).col}/${cellOf(b).span}`;
    expect(at("畫面分支")).toBe("1/2");
    expect(at("規格關卡")).toBe("3/1");
    expect(at("審查關卡")).toBe("5/1");
    expect(at("驗證關卡")).toBe("6/1");
    for (const [i, b] of (["入口", "分辨", "規格", "實作", "審查", "驗證", "上線", "監控"] as const).entries()) {
      expect(at(b)).toBe(`${i + 1}/1`);
    }
    expect(at("補資訊")).toBe("1/2");
    expect(at("待決定")).toBe("3/2");
    expect(at("不做")).toBe("5/1");
    expect(at("異常")).toBe("6/2");
  });

  it("實作框的筆數上限是 6", () => {
    expect(cellOf("實作").cap).toBe(6);
  });
});
