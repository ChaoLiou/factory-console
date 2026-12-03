import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { scanDir } from "./check-secrets.mjs";

const dirs = [];
function tmp() {
  const d = mkdtempSync(join(tmpdir(), "secrets-"));
  dirs.push(d);
  return d;
}
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true });
});

const PREFIXES = ["ghp_", "gho_", "ghu_", "ghs_", "ghr_", "github_pat_"];

describe("check-secrets", () => {
  it.each(PREFIXES)("%s 開頭的字串被擋，含子目錄", (prefix) => {
    const d = tmp();
    mkdirSync(join(d, "web"));
    writeFileSync(join(d, "web", "app.js"), `const x = "${prefix}abcDEF0123456789";`);
    const hits = scanDir(d);
    expect(hits).toHaveLength(1);
    expect(hits[0].file).toContain("app.js");
  });

  it("乾淨的目錄沒有命中", () => {
    const d = tmp();
    writeFileSync(join(d, "app.js"), "console.log('hello')");
    expect(scanDir(d)).toEqual([]);
  });

  it("命令列：dist 裡有 ghp_ 字串時以非零結束", () => {
    const d = tmp();
    writeFileSync(join(d, "a.js"), "ghp_abcDEF0123456789");
    let code = 0;
    try {
      execFileSync("node", ["scripts/check-secrets.mjs", d], { stdio: "pipe" });
    } catch (e) {
      code = e.status;
    }
    expect(code).not.toBe(0);
  });

  it("命令列：目錄不存在時失敗，不當成沒事", () => {
    let code = 0;
    try {
      execFileSync("node", ["scripts/check-secrets.mjs", join(tmp(), "nope")], { stdio: "pipe" });
    } catch (e) {
      code = e.status;
    }
    expect(code).not.toBe(0);
  });
});
