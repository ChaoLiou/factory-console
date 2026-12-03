import { describe, expect, it } from "vitest";
import { lockfileViolation } from "./check-lockfile.mjs";

describe("check-lockfile", () => {
  it("只改 package-lock.json 時失敗", () => {
    expect(lockfileViolation(["package-lock.json", "README.md"])).toBe(true);
  });

  it("package.json 一起改時通過", () => {
    expect(lockfileViolation(["package-lock.json", "package.json"])).toBe(false);
  });

  it("都沒改時通過", () => {
    expect(lockfileViolation(["src/server/app.ts"])).toBe(false);
  });
});
