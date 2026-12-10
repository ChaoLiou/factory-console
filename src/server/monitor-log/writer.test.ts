import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createMonitorLogWriter } from "./writer.ts";
import type { MonitorLogLine } from "./record.ts";

const DAY = 86_400_000;
const T0 = Date.parse("2026-12-08T00:00:00.000Z");

function line(ms: number, path = "/api/health"): MonitorLogLine {
  return { t: new Date(ms).toISOString(), path, status: 200, kind: "" };
}

function rows(file: string): MonitorLogLine[] {
  return readFileSync(file, "utf8")
    .split("\n")
    .filter((l) => l !== "")
    .map((l) => JSON.parse(l) as MonitorLogLine);
}

afterEach(() => vi.restoreAllMocks());

describe("writer", () => {
  it("日誌檔不存在時，第一次寫入後出現一行，目錄自動建立", () => {
    const dir = mkdtempSync(join(tmpdir(), "mlog-"));
    const file = join(dir, "a", "b", "console.jsonl");
    const w = createMonitorLogWriter({ file, retentionDays: 30, now: () => T0 });
    w.write(line(T0));
    expect(rows(file)).toEqual([line(T0)]);
    expect(readFileSync(file, "utf8").endsWith("\n")).toBe(true);
  });

  it("第一次寫入丟掉 31 天前的行，留 29 天前的", () => {
    const dir = mkdtempSync(join(tmpdir(), "mlog-"));
    const file = join(dir, "console.jsonl");
    const old = line(T0 - 31 * DAY, "/old");
    const fresh = line(T0 - 29 * DAY, "/fresh");
    writeFileSync(file, `${JSON.stringify(old)}\n${JSON.stringify(fresh)}\n`);
    const w = createMonitorLogWriter({ file, retentionDays: 30, now: () => T0 });
    w.write(line(T0, "/new"));
    expect(rows(file).map((r) => r.path)).toEqual(["/fresh", "/new"]);
  });

  it("寫完再讀：清理讀到的是上一次附加之後的內容，不是快取的舊內容", () => {
    const dir = mkdtempSync(join(tmpdir(), "mlog-"));
    const file = join(dir, "console.jsonl");
    writeFileSync(file, `${JSON.stringify(line(T0 - DAY, "/a"))}\n`);
    let now = T0;
    const w = createMonitorLogWriter({ file, retentionDays: 30, now: () => now });
    w.write(line(T0, "/b")); // 清理讀了 /a（進快取），再附加 /b
    now = T0 + 2 * DAY;
    w.write(line(now, "/c")); // 清理要讀到 /a 與 /b，才不會把 /b 弄丟
    expect(rows(file).map((r) => r.path)).toEqual(["/a", "/b", "/c"]);
  });

  it("不合格的行清理時保留", () => {
    const dir = mkdtempSync(join(tmpdir(), "mlog-"));
    const file = join(dir, "console.jsonl");
    writeFileSync(file, "不是 JSON\n");
    const w = createMonitorLogWriter({ file, retentionDays: 30, now: () => T0 });
    w.write(line(T0));
    expect(readFileSync(file, "utf8").split("\n")[0]).toBe("不是 JSON");
  });

  it("一天內第二次寫入不清理，超過一天之後的下一次才清理", () => {
    const dir = mkdtempSync(join(tmpdir(), "mlog-"));
    const file = join(dir, "console.jsonl");
    let now = T0;
    const w = createMonitorLogWriter({ file, retentionDays: 30, now: () => now });
    w.write(line(T0));
    // 手動塞一行過期的；一天內再寫，它不該被丟。
    writeFileSync(file, `${JSON.stringify(line(T0 - 40 * DAY, "/old"))}\n`, { flag: "a" });
    now = T0 + DAY / 2;
    w.write(line(now));
    expect(rows(file).map((r) => r.path)).toContain("/old");
    now = T0 + DAY + 1;
    w.write(line(now));
    expect(rows(file).map((r) => r.path)).not.toContain("/old");
  });

  it("目錄是檔案時 write 不丟出，標準錯誤只印一次", () => {
    const dir = mkdtempSync(join(tmpdir(), "mlog-"));
    const blocker = join(dir, "blocker");
    writeFileSync(blocker, "x");
    const spy = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    const w = createMonitorLogWriter({ file: join(blocker, "console.jsonl"), retentionDays: 30, now: () => T0 });
    expect(() => w.write(line(T0))).not.toThrow();
    expect(() => w.write(line(T0))).not.toThrow();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(existsSync(join(blocker, "console.jsonl"))).toBe(false);
  });
});
