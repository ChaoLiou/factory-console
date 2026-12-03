import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { getCredential, hasCredential, initCredential } from "./credential.ts";

describe("credential", () => {
  it("source 是 seed 時不跑 gh，一律當沒有憑證", () => {
    let calls = 0;
    initCredential("seed", () => {
      calls++;
      return "tok";
    });
    expect(calls).toBe(0);
    expect(hasCredential()).toBe(false);
    expect(getCredential()).toBeUndefined();
  });

  it("source 是 github 時跑一次 gh auth token，留在模組內", () => {
    const argv: string[][] = [];
    initCredential("github", (args) => {
      argv.push(args);
      return "gho_fake\n";
    });
    expect(argv).toEqual([["auth", "token"]]);
    expect(hasCredential()).toBe(true);
    expect(getCredential()).toBe("gho_fake");
  });

  it("執行後 process.env 沒有多出任何鍵", () => {
    const before = Object.keys(process.env).sort();
    initCredential("github", () => "gho_fake");
    expect(Object.keys(process.env).sort()).toEqual(before);
    expect(Object.values(process.env)).not.toContain("gho_fake");
  });

  it("gh 失敗或回空字串時當沒有憑證，不拋出", () => {
    initCredential("github", () => {
      throw new Error("gh missing");
    });
    expect(hasCredential()).toBe(false);
    initCredential("github", () => "  \n");
    expect(hasCredential()).toBe(false);
  });

  it("src/server 裡只有 source/github.ts 與 events/writer.ts 會匯入 credential", () => {
    const root = join(import.meta.dirname);
    const importers: string[] = [];
    const walk = (dir: string): void => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.ts$/.test(e.name) && !e.name.endsWith(".test.ts")) {
          if (/from\s+["'][^"']*credential(\.ts|\.js)?["']/.test(readFileSync(p, "utf8"))) {
            importers.push(p.slice(root.length + 1));
          }
        }
      }
    };
    walk(root);
    // B1 時 main.ts 要初始化它，但只呼叫 initCredential / hasCredential，不取值。
    const allowed = new Set(["source/github.ts", "events/writer.ts", "main.ts", "app.ts"]);
    for (const f of importers) expect(allowed.has(f)).toBe(true);
    for (const f of importers.filter((f) => f === "main.ts" || f === "app.ts")) {
      expect(readFileSync(join(root, f), "utf8")).not.toMatch(/getCredential/);
    }
  });
});
