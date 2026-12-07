import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkLine, monitorLogPath, OTHER_PATH, RETENTION_DAYS } from "./record.ts";

const good = { t: "2026-12-08T01:02:03.000Z", path: "/api/health", status: 200, kind: "" };

describe("checkLine", () => {
  it("合格的行判合格", () => {
    expect(checkLine(good)).toEqual(good);
    expect(checkLine({ ...good, status: 500, kind: "TypeError" })).not.toBeUndefined();
  });

  it("多出欄位、缺欄位都不合格", () => {
    expect(checkLine({ ...good, extra: 1 })).toBeUndefined();
    const { kind: _k, ...missing } = good;
    expect(checkLine(missing)).toBeUndefined();
  });

  it("型別不對不合格", () => {
    expect(checkLine({ ...good, path: 1 })).toBeUndefined();
    expect(checkLine({ ...good, kind: null })).toBeUndefined();
    expect(checkLine({ ...good, status: "200" })).toBeUndefined();
    expect(checkLine({ ...good, t: 5 })).toBeUndefined();
    expect(checkLine(null)).toBeUndefined();
    expect(checkLine([])).toBeUndefined();
    expect(checkLine("x")).toBeUndefined();
  });

  it("status 不在 100–599 或不是整數不合格", () => {
    for (const status of [99, 600, 200.5, Number.NaN]) {
      expect(checkLine({ ...good, status })).toBeUndefined();
    }
    expect(checkLine({ ...good, status: 100 })).not.toBeUndefined();
    expect(checkLine({ ...good, status: 599 })).not.toBeUndefined();
  });

  it("t 解析不出時間不合格", () => {
    expect(checkLine({ ...good, t: "昨天" })).toBeUndefined();
  });
});

describe("常數", () => {
  it("日誌路徑", () => {
    expect(monitorLogPath("/x/y")).toBe(join("/x/y", ".factory", "monitor", "console.jsonl"));
  });
  it("保留天數與其他", () => {
    expect(RETENTION_DAYS).toBe(30);
    expect(OTHER_PATH).toBe("(其他)");
  });
});
