import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "..", "..");
const doc = readFileSync(join(ROOT, "docs", "design-system.md"), "utf8");

describe("docs/design-system.md", () => {
  it("開頭寫明基底與授權", () => {
    expect(doc).toContain("IBM Carbon");
    expect(doc).toContain("Apache-2.0");
  });

  it("七個文字角色都寫了", () => {
    for (const role of [
      "Primary Title",
      "Primary Metric",
      "Secondary Metric",
      "Secondary Text",
      "Field Label",
      "Code & Metadata",
      "Status Badge",
    ]) {
      expect(doc).toContain(role);
    }
  });

  it("Status Card 的三段與四種外框狀態都寫了", () => {
    for (const word of ["Header", "Metric", "Footer", "running", "warning", "error", "idle"]) {
      expect(doc).toContain(word);
    }
  });

  it("不出現 Tailwind class，也不寫死十六進位色碼", () => {
    expect(doc).not.toMatch(/text-/);
    expect(doc).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it("字元數不超過 2000", () => {
    // 800 tokens 約 1500 個中文字。token 數沒有精確的測法，字元數是代用的量。
    expect(doc.length).toBeLessThanOrEqual(2000);
  });
});
