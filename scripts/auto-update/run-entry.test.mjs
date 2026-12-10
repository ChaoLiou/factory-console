// 真的進入點：經過 current 連結啟動 run.mjs，確認它有動作。
// 注入假依賴的測試測不到「是不是被直接執行」那個判斷（#557）。
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const HERE = fileURLToPath(new URL(".", import.meta.url));
let root;

afterEach(() => {
  if (root) rmSync(root, { recursive: true, force: true });
  root = undefined;
});

describe("run.mjs 的進入點", () => {
  it("經過 current 連結啟動時會動作，至少印出一行紀錄", () => {
    root = mkdtempSync(join(tmpdir(), "fc-entry-"));
    const release = join(root, "releases", "aaa");
    mkdirSync(join(release, "scripts"), { recursive: true });
    cpSync(HERE, join(release, "scripts", "auto-update"), { recursive: true });
    symlinkSync(release, join(root, "current"));

    const out = execFileSync(process.execPath, [join(root, "current", "scripts", "auto-update", "run.mjs")], {
      env: {
        PATH: process.env.PATH,
        HOME: root,
        AUTO_UPDATE_ROOT: root,
        AUTO_UPDATE_REPO: join(root, "no-such-repo"),
        AUTO_UPDATE_SERVICE: "factory-console",
        AUTO_UPDATE_HEALTH_URL: "http://127.0.0.1:1/api/health",
      },
      encoding: "utf8",
    });
    expect(out).toMatch(/^\d{4}-\d{2}-\d{2}T\S+ fetch fetch-failed$/m);
  });
});
