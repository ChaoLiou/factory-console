import { describe, expect, it } from "vitest";
import { getTrace, NO_TRACE } from "./traces.ts";

describe("動作紀錄", () => {
  it("對任何任務、任何站都回沒有", () => {
    for (const n of [0, 1, 6, 9999, -1, Number.NaN]) {
      for (const s of ["入口", "分辨", "規格", "實作", "審查", "驗證", "上線", "監控", "亂"]) {
        expect(getTrace(n, s)).toBe(NO_TRACE);
      }
    }
    expect(NO_TRACE).toBeNull();
  });
});
