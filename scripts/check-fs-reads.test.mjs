import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { scanDir, scanSource } from "./check-fs-reads.mjs";

const dirs = [];
function tmp() {
  const d = mkdtempSync(join(tmpdir(), "fs-reads-"));
  dirs.push(d);
  return d;
}
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true });
});

describe("scanSource", () => {
  it("具名匯入命中", () => {
    const hits = scanSource('import { readFileSync } from "node:fs";');
    expect(hits).toEqual([{ line: 1, name: "readFileSync" }]);
  });

  it("改名匯入命中，readFileSync 本身就是命中", () => {
    const hits = scanSource('import { readFileSync as r } from "node:fs";');
    expect(hits).toEqual([{ line: 1, name: "readFileSync" }]);
  });

  it("屬性呼叫命中，行號正確", () => {
    const hits = scanSource("const a = 1;\nconst b = fs.readdirSync(dir);\n");
    expect(hits).toEqual([{ line: 2, name: "readdirSync" }]);
  });

  it("字串鍵命中", () => {
    const hits = scanSource('const x = fs["readFileSync"](p);');
    expect(hits).toEqual([{ line: 1, name: "readFileSync" }]);
  });

  it("註解與字串裡提到的不命中", () => {
    const text = [
      "// 不要用 readFileSync",
      "/* readdirSync",
      "   readFileSync */",
      'const a = "請走 fs-cache，不要 readFileSync(path)";',
      "const b = `也不要 readdirSync ${x}`;",
      "const c = 'readFileSync 是被禁的';",
    ].join("\n");
    expect(scanSource(text)).toEqual([]);
  });

  it("識別字的一部分不命中", () => {
    expect(scanSource("const readFileSyncX = 1; myreaddirSync();")).toEqual([]);
  });

  it("乾淨的檔案不命中", () => {
    const text = 'import { existsSync, statSync } from "node:fs";\nexistsSync(p); statSync(p);';
    expect(scanSource(text)).toEqual([]);
  });

  it("樣板字串的運算式裡的呼叫命中", () => {
    const hits = scanSource("const s = `${readFileSync(p)}`;");
    expect(hits).toEqual([{ line: 1, name: "readFileSync" }]);
  });
});

describe("scanDir", () => {
  it("只回報違規檔，跳過 .test.ts 與 fs-cache.ts，含行號", () => {
    const d = tmp();
    mkdirSync(join(d, "local"));
    writeFileSync(join(d, "bad.ts"), "const a = 1;\nreadFileSync(p);\n");
    writeFileSync(join(d, "bad.test.ts"), "readFileSync(p);\n");
    writeFileSync(join(d, "bad.test.tsx"), "readFileSync(p);\n");
    writeFileSync(join(d, "local", "fs-cache.ts"), "readFileSync(p);\n");
    writeFileSync(join(d, "note.md"), "readFileSync(p);\n");
    const hits = scanDir(d);
    expect(hits).toHaveLength(1);
    expect(hits[0].file).toContain("bad.ts");
    expect(hits[0].file).not.toContain("test");
    expect(hits[0].line).toBe(2);
  });

  it("掃真正的 src/server/ 沒有命中", () => {
    expect(scanDir("src/server")).toEqual([]);
  });
});

describe("命令列", () => {
  it("有違規時結束碼 1，輸出含檔名與行號", () => {
    const d = tmp();
    writeFileSync(join(d, "bad.ts"), "\nreadFileSync(p);\n");
    let code = 0;
    let err = "";
    try {
      execFileSync("node", ["scripts/check-fs-reads.mjs", d], { stdio: "pipe" });
    } catch (e) {
      code = e.status;
      err = String(e.stderr) + String(e.stdout);
    }
    expect(code).toBe(1);
    expect(err).toContain("bad.ts:2：直接呼叫 readFileSync，請走 fs-cache");
  });

  it("乾淨時結束碼 0", () => {
    const d = tmp();
    writeFileSync(join(d, "ok.ts"), "export const a = 1;\n");
    const out = execFileSync("node", ["scripts/check-fs-reads.mjs", d], { stdio: "pipe" });
    expect(String(out).trim().split("\n")).toHaveLength(1);
  });
});

describe("不新增依賴與登記", () => {
  it("腳本的 import 只有 node: 內建模組", () => {
    const text = readFileSync("scripts/check-fs-reads.mjs", "utf8");
    const specs = [...text.matchAll(/^\s*import\s[^;]*?from\s+["']([^"']+)["']/gm)].map((m) => m[1]);
    expect(specs.length).toBeGreaterThan(0);
    for (const s of specs) expect(s.startsWith("node:")).toBe(true);
    expect(text).not.toMatch(/require\(|import\(/);
  });

  it("checks.json 登記 check:fs-reads，紅了擋合併", () => {
    const checks = JSON.parse(readFileSync(".factory/checks.json", "utf8"));
    const entry = checks.ci.find((c) => String(c.command ?? "").includes("check:fs-reads"));
    expect(entry).toBeDefined();
    expect(entry.red_blocks_merge).toBe(true);
  });

  it("package.json 有 check:fs-reads", () => {
    const pkg = JSON.parse(readFileSync("package.json", "utf8"));
    expect(pkg.scripts["check:fs-reads"]).toBe("node scripts/check-fs-reads.mjs src/server");
  });
});
