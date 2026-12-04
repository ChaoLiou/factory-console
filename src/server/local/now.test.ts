import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { readSeedNow } from "./now.ts";

function seedWith(content: string | null): string {
  const dir = mkdtempSync(join(tmpdir(), "now-"));
  if (content !== null) writeFileSync(join(dir, "now.txt"), content);
  return dir;
}

describe("readSeedNow", () => {
  it("回 now.txt 那一行", () => {
    expect(readSeedNow(seedWith("2026-12-04T12:00:00Z\n"))).toBe("2026-12-04T12:00:00Z");
  });

  it("repo 自己的 seed/now.txt 讀得到", () => {
    const now = readSeedNow(resolve(import.meta.dirname, "..", "..", "..", "seed"));
    expect(Number.isNaN(Date.parse(now))).toBe(false);
  });

  it("不是 ISO 8601 就丟錯，訊息寫出檔名", () => {
    expect(() => readSeedNow(seedWith("abc\n"))).toThrow(/now\.txt/);
  });

  it("日期對但不是 ISO 8601 的寫法也丟錯", () => {
    expect(() => readSeedNow(seedWith("Dec 4 2026"))).toThrow(/now\.txt/);
  });

  it("讀不到就丟錯，訊息寫出檔名", () => {
    expect(() => readSeedNow(seedWith(null))).toThrow(/now\.txt/);
  });
});
