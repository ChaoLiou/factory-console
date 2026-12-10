import { describe, expect, it } from "vitest";
import { pageTitle } from "./title.ts";

describe("pageTitle", () => {
  it("0 筆只寫 Fac Console", () => {
    expect(pageTitle(0)).toBe("Fac Console");
  });
  it("1 筆", () => {
    expect(pageTitle(1)).toBe("(1) Fac Console");
  });
  it("128 筆不縮寫", () => {
    expect(pageTitle(128)).toBe("(128) Fac Console");
  });
});
