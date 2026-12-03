import { describe, expect, it } from "vitest";
import type { RawRelations } from "../source/types.ts";
import { relate, type RawResult } from "./relate.ts";

const raw = (over: Partial<RawRelations> = {}): RawResult => ({
  ok: true,
  raw: { sub_issues: [], blocked_by: [], mentioned_by: [], ...over },
});
const tasks = (...nums: number[]) => nums.map((number) => ({ number }));

describe("relate", () => {
  it("清單外的編號被丟掉", () => {
    const out = relate(tasks(1, 2), {
      1: raw({ parent: 99, sub_issues: [2, 98], blocked_by: [97], mentioned_by: [96] }),
      2: raw(),
    });
    expect(out[1]).toMatchObject({ status: "ok", parent: null, children: [2], blocked_by: [], mentioned_by: [] });
  });

  it("blocks 由 blocked_by 反推", () => {
    const out = relate(tasks(1, 2, 3), { 1: raw(), 2: raw({ blocked_by: [1] }), 3: raw({ blocked_by: [1] }) });
    expect(out[1]?.blocks).toEqual([2, 3]);
    expect(out[2]?.blocks).toEqual([]);
  });

  it("拆分存在時，提到被拿掉（兩個方向）", () => {
    const out = relate(tasks(1, 2), {
      1: raw({ sub_issues: [2], mentioned_by: [2] }),
      2: raw({ parent: 1, mentioned_by: [1] }),
    });
    expect(out[1]?.mentioned_by).toEqual([]);
    expect(out[2]?.mentioned_by).toEqual([]);
  });

  it("先後存在時，提到被拿掉（兩個方向）", () => {
    const out = relate(tasks(1, 2), {
      1: raw({ mentioned_by: [2] }),
      2: raw({ blocked_by: [1], mentioned_by: [1] }),
    });
    expect(out[1]?.mentioned_by).toEqual([]);
    expect(out[2]?.mentioned_by).toEqual([]);
  });

  it("沒有別的關係的提到留著", () => {
    const out = relate(tasks(1, 2), { 1: raw({ mentioned_by: [2] }), 2: raw() });
    expect(out[1]?.mentioned_by).toEqual([2]);
  });

  it("某筆 unreadable：別筆的 blocks 不替它補，它的欄位全空", () => {
    const out = relate(tasks(1, 2), {
      1: { ok: false, reason: "GitHub 說不行" },
      2: raw({ blocked_by: [1], sub_issues: [] }),
    });
    expect(out[1]).toEqual({
      status: "unreadable",
      parent: null,
      children: [],
      blocked_by: [],
      blocks: [],
      mentioned_by: [],
      reason: "GitHub 說不行",
    });
    expect(out[2]?.status).toBe("ok");
    expect(out[2]?.blocked_by).toEqual([1]);
  });

  it("沒有結果的任務當 unreadable", () => {
    const out = relate(tasks(1), {});
    expect(out[1]?.status).toBe("unreadable");
  });

  it("每個清單由小到大", () => {
    const out = relate(tasks(5, 3, 9, 1), {
      1: raw({ sub_issues: [9, 3, 5], blocked_by: [9, 5], mentioned_by: [5, 3] }),
      3: raw(),
      5: raw(),
      9: raw({ blocked_by: [1] }),
    });
    expect(out[1]).toMatchObject({ children: [3, 5, 9], blocked_by: [5, 9], blocks: [9], mentioned_by: [] });
    expect(Object.keys(out).map(Number)).toEqual([1, 3, 5, 9]);
  });

  it("沒有結果也沒有任務時回空", () => {
    expect(relate([], {})).toEqual({});
  });
});
