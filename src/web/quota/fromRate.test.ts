import { describe, expect, it } from "vitest";
import { quotaFromRate } from "./fromRate.ts";

const RESET = "2026-12-10T03:16:00.000Z";
const before = Date.parse("2026-12-10T02:00:00.000Z");
const after = Date.parse("2026-12-10T04:00:00.000Z");

describe("quotaFromRate", () => {
  it("沒有 rate 或剩 500 以上：沒有橫幅", () => {
    expect(quotaFromRate(null, before)).toBeNull();
    expect(quotaFromRate({ remaining: 500, reset: RESET }, before)).toBeNull();
  });
  it("剩 499 是 low，帶剩餘次數與重置時間", () => {
    expect(quotaFromRate({ remaining: 499, reset: RESET }, before)).toEqual({ state: "low", remaining: 499, reset_at: RESET });
  });
  it("剩 0 且還沒重置是 out；重置過了就沒有橫幅", () => {
    expect(quotaFromRate({ remaining: 0, reset: RESET }, before)).toEqual({ state: "out", remaining: 0, reset_at: RESET });
    expect(quotaFromRate({ remaining: 0, reset: RESET }, after)).toBeNull();
  });
  it("重置時間讀不懂：沒有橫幅", () => {
    expect(quotaFromRate({ remaining: 10, reset: "壞的" }, before)).toBeNull();
  });
});
