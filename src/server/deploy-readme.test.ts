import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "..", "..");
const doc = readFileSync(join(ROOT, "deploy", "README.md"), "utf8");

function section(title: string): string {
  const start = doc.indexOf(`## ${title}`);
  expect(start).toBeGreaterThanOrEqual(0);
  const rest = doc.slice(start + 3);
  const next = rest.search(/\n## /);
  return next === -1 ? rest : rest.slice(0, next);
}

describe("deploy/README.md", () => {
  it("第一次遷移有把 console.config.json 放到 <根目錄> 的指令", () => {
    const migrate = section("第一次遷移");
    expect(migrate).toMatch(/cp [^\n]*console\.config\.json[^\n]*<根目錄>\/console\.config\.json/);
  });

  it("服務檔可選地加 CONSOLE_CONFIG", () => {
    const migrate = section("第一次遷移");
    expect(migrate).toContain("Environment=CONSOLE_CONFIG=<根目錄>/console.config.json");
  });

  it("安裝後檢查有 local_path 的那一項", () => {
    const check = section("安裝後檢查");
    expect(check).toContain("local_path");
    expect(check).toContain("release 目錄");
  });

  it("不含憑證樣式", () => {
    expect(doc).not.toMatch(/(?:ghp_|gho_|ghu_|ghs_|ghr_|github_pat_)[A-Za-z0-9_]+/);
    expect(doc).not.toMatch(/-----BEGIN [A-Z ]*PRIVATE KEY-----/);
    expect(doc).not.toMatch(/\b(?:token|secret|password)\s*[=:]\s*\S{8,}/i);
  });
});
