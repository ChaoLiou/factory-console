import { describe, expect, it } from "vitest";
import { pageTitle } from "./title.ts";

describe("pageTitle", () => {
  it("三種都是 0 時沒有數字", () => {
    expect(pageTitle({ owner: 0, parked: 0, auto: 0 })).toBe("Fac Console");
  });
  it("三個數字都寫，各自帶名稱，順序同待決定卡", () => {
    expect(pageTitle({ owner: 2, parked: 3, auto: 1 })).toBe("(親自決定 2・待開工 3・自動決定 1) Fac Console");
  });
  it("一種是 0 時仍寫出 0", () => {
    expect(pageTitle({ owner: 0, parked: 0, auto: 3 })).toBe("(親自決定 0・待開工 0・自動決定 3) Fac Console");
    expect(pageTitle({ owner: 0, parked: 2, auto: 0 })).toBe("(親自決定 0・待開工 2・自動決定 0) Fac Console");
  });
  it("128 筆不縮寫", () => {
    expect(pageTitle({ owner: 100, parked: 0, auto: 28 })).toBe("(親自決定 100・待開工 0・自動決定 28) Fac Console");
  });
});
