import { describe, expect, it } from "vitest";
import { pageTitle } from "./title.ts";

describe("pageTitle", () => {
  it("兩種都是 0 時沒有數字", () => {
    expect(pageTitle({ owner: 0, auto: 0 })).toBe("Fac Console");
  });
  it("兩個數字都寫，各自帶名稱", () => {
    expect(pageTitle({ owner: 2, auto: 1 })).toBe("(要介入 2・代處理 1) Fac Console");
  });
  it("一種是 0 時仍寫出 0", () => {
    expect(pageTitle({ owner: 0, auto: 3 })).toBe("(要介入 0・代處理 3) Fac Console");
    expect(pageTitle({ owner: 1, auto: 0 })).toBe("(要介入 1・代處理 0) Fac Console");
  });
  it("128 筆不縮寫", () => {
    expect(pageTitle({ owner: 100, auto: 28 })).toBe("(要介入 100・代處理 28) Fac Console");
  });
});
