import { describe, expect, it } from "vitest";
import { repoInitials } from "./repoInitials.ts";

describe("repoInitials", () => {
  it("兩段以上：前兩段各取第一個字", () => {
    expect(repoInitials("factory-console")).toBe("FC");
    expect(repoInitials("a_b.c")).toBe("AB");
  });
  it("一段：取前兩個字；只有一個字就一個字", () => {
    expect(repoInitials("factory")).toBe("FA");
    expect(repoInitials("x")).toBe("X");
  });
  it("前後與連續的分隔符被丟掉", () => {
    expect(repoInitials("-a--b-")).toBe("AB");
    expect(repoInitials("a-")).toBe("A");
    expect(repoInitials("..ab")).toBe("AB");
  });
  it("中文與 emoji 不被切一半", () => {
    expect(repoInitials("工廠控制台")).toBe("工廠");
    expect(repoInitials("工廠-控制台")).toBe("工控");
    expect(repoInitials("😀😀x")).toBe("😀😀");
    expect(repoInitials("😀-x")).toBe("😀X");
  });
});
