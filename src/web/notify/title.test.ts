import { describe, expect, it } from "vitest";
import { pageTitle } from "./title.ts";

describe("pageTitle", () => {
  it("0 筆只寫控制台", () => {
    expect(pageTitle(0)).toBe("控制台");
  });
  it("1 筆", () => {
    expect(pageTitle(1)).toBe("(1) 控制台");
  });
  it("128 筆不縮寫", () => {
    expect(pageTitle(128)).toBe("(128) 控制台");
  });
});
