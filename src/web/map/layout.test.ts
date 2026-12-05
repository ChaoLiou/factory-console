import { describe, expect, it } from "vitest";
import type { Box } from "../../shared/model.ts";
import { BANDS, CELLS, MAP_HEIGHT, MAP_WIDTH, cellOf, type Row } from "./layout.ts";

const ALL: Exclude<Box, "異常">[] = [
  "畫面分支", "規格關卡", "審查關卡", "驗證關卡",
  "入口", "分辨", "規格", "實作", "審查", "驗證", "上線", "監控",
  "補資訊", "待決定", "不做",
];
const area = (b: Exclude<Box, "異常">): number => cellOf(b).w * cellOf(b).h;

describe("產線圖的版面", () => {
  it("除了異常，每一個 Box 恰好有一格", () => {
    expect(CELLS.map((c) => c.box).sort()).toEqual([...ALL].sort());
    for (const b of ALL) expect(CELLS.filter((c) => c.box === b)).toHaveLength(1);
  });

  it("待決定面積最大", () => {
    for (const b of ALL) if (b !== "待決定") expect(area("待決定"), b).toBeGreaterThan(area(b));
  });

  it("規格關卡與實作大於審查關卡", () => {
    expect(area("規格關卡")).toBeGreaterThan(area("審查關卡"));
    expect(area("實作")).toBeGreaterThan(area("審查關卡"));
  });

  it("審查關卡大於入口、分辨、審查、驗證、上線、監控", () => {
    for (const b of ["入口", "分辨", "審查", "驗證", "上線", "監控"] as const) {
      expect(area("審查關卡"), b).toBeGreaterThan(area(b));
    }
  });

  it("三排的 y 範圍不重疊", () => {
    const span = (row: Row): [number, number] => {
      const cs = CELLS.filter((c) => c.row === row);
      return [Math.min(...cs.map((c) => c.y)), Math.max(...cs.map((c) => c.y + c.h))];
    };
    const [t, m, b] = [span("top"), span("mid"), span("bottom")];
    expect(t[1]).toBeLessThan(m[0]);
    expect(m[1]).toBeLessThan(b[0]);
  });

  it("每一格都在圖裡面，同一排的格子彼此不重疊", () => {
    for (const c of CELLS) {
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x + c.w).toBeLessThanOrEqual(MAP_WIDTH);
      expect(c.y + c.h).toBeLessThanOrEqual(MAP_HEIGHT);
    }
    for (const a of CELLS) {
      for (const b of CELLS) {
        if (a === b) continue;
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        expect(apart, `${a.box} 與 ${b.box}`).toBe(true);
      }
    }
  });

  it("每一排各有一條底色帶，格子落在自己那一排的帶裡", () => {
    for (const c of CELLS) {
      const band = BANDS.find((x) => x.row === c.row)!;
      expect(c.y).toBeGreaterThanOrEqual(band.y);
      expect(c.y + c.h).toBeLessThanOrEqual(band.y + band.h);
    }
  });

  it("實作框的筆數上限是 6", () => {
    expect(cellOf("實作").cap).toBe(6);
  });
});
