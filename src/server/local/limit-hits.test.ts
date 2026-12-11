import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { clearFsCache } from "./fs-cache.ts";
import { readLimitCooldown } from "./limit-hits.ts";

let dir: string;
let path: string;
const NOW = Date.parse("2026-12-04T12:00:00Z");

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "limit-hits-"));
  path = join(dir, "dispatch-outcome.json");
  clearFsCache();
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function write(v: unknown): void {
  writeFileSync(path, typeof v === "string" ? v : JSON.stringify(v));
}

describe("readLimitCooldown", () => {
  it("非數字鍵上的 limit 也算", () => {
    write({ monitor: { result: "limit", at: "2026-12-04T11:55:00Z" } });
    expect(readLimitCooldown(path, 15, NOW)).toEqual({ ok: true, minutes_left: 10 });
  });

  it("取最大的 at，不是 limit 的不算", () => {
    write({
      "1": { result: "limit", at: "2026-12-04T11:50:00Z" },
      "2": { result: "limit", at: "2026-12-04T11:58:00Z" },
      "3": { result: "advanced", at: "2026-12-04T11:59:59Z" },
    });
    expect(readLimitCooldown(path, 15, NOW)).toEqual({ ok: true, minutes_left: 13 });
  });

  it("at 格式不對當沒有", () => {
    write({
      "1": { result: "limit", at: "2026-12-04 11:58:00" },
      "2": { result: "limit", at: "zzzz" },
      "3": { result: "limit" },
      "4": { result: "limit", at: 5 },
    });
    expect(readLimitCooldown(path, 15, NOW)).toEqual({ ok: true, minutes_left: 0 });
  });

  it("剩 12 分 1 秒回 13，剩整 12 分回 12", () => {
    write({ "1": { result: "limit", at: "2026-12-04T11:57:01Z" } });
    expect(readLimitCooldown(path, 15, NOW)).toEqual({ ok: true, minutes_left: 13 });
    write({ "1": { result: "limit", at: "2026-12-04T11:57:00Z" } });
    clearFsCache();
    expect(readLimitCooldown(path, 15, NOW)).toEqual({ ok: true, minutes_left: 12 });
  });

  it("過了冷卻回 0，不回負數", () => {
    write({ "1": { result: "limit", at: "2026-12-04T10:00:00Z" } });
    expect(readLimitCooldown(path, 15, NOW)).toEqual({ ok: true, minutes_left: 0 });
  });

  it("沒寫分鐘數用 15", () => {
    write({ "1": { result: "limit", at: "2026-12-04T12:00:00Z" } });
    expect(readLimitCooldown(path, undefined, NOW).minutes_left).toBe(15);
    expect(readLimitCooldown(path, 30, NOW).minutes_left).toBe(30);
  });

  it("檔案不在回 ok: true、0", () => {
    expect(readLimitCooldown(join(dir, "nope.json"), 15, NOW)).toEqual({ ok: true, minutes_left: 0 });
  });

  it("檔案壞掉或不是物件回 ok: false", () => {
    write("{not json");
    expect(readLimitCooldown(path, 15, NOW)).toEqual({ ok: false, minutes_left: 0 });
    write([1, 2]);
    clearFsCache();
    expect(readLimitCooldown(path, 15, NOW)).toEqual({ ok: false, minutes_left: 0 });
  });

  it("值不是物件的鍵略過", () => {
    write({ "1": "limit", "2": null, "3": { result: "limit", at: "2026-12-04T11:59:00Z" } });
    expect(readLimitCooldown(path, 15, NOW).minutes_left).toBe(14);
  });
});
