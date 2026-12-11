import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createFsCache } from "./fs-cache.ts";
import { computeNext, listReports, parseMetrics, readReport } from "./reports.ts";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "reports-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("listReports", () => {
  it("只收真的日期的 .md，新到舊", () => {
    for (const n of ["2026-11-20.md", "2026-12-03.md", "2026-02-30.md", "notes.txt", "2026-12-01.txt", "x.md"]) {
      writeFileSync(join(dir, n), "x");
    }
    mkdirSync(join(dir, "2026-10-01.md"));
    expect(listReports(dir, createFsCache())).toEqual({ ok: true, dates: ["2026-12-03", "2026-11-20"] });
  });

  it("符號連結指到目錄外的不列", () => {
    const outside = mkdtempSync(join(tmpdir(), "reports-out-"));
    try {
      writeFileSync(join(outside, "a.md"), "secret");
      symlinkSync(join(outside, "a.md"), join(dir, "2026-12-01.md"));
      writeFileSync(join(dir, "2026-12-02.md"), "ok");
      const c = createFsCache();
      expect(listReports(dir, c).dates).toEqual(["2026-12-02"]);
      expect(readReport(dir, "2026-12-01", c)).toBeNull();
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it("目錄不存在是 ok 空清單，目錄是檔案是 ok: false", () => {
    expect(listReports(join(dir, "nope"), createFsCache())).toEqual({ ok: true, dates: [] });
    writeFileSync(join(dir, "f"), "x");
    expect(listReports(join(dir, "f"), createFsCache())).toEqual({ ok: false, dates: [] });
  });
});

describe("readReport", () => {
  it("原樣回全文，換行不轉", () => {
    writeFileSync(join(dir, "2026-12-03.md"), "a\r\n<b>x</b>\n");
    expect(readReport(dir, "2026-12-03", createFsCache())).toBe("a\r\n<b>x</b>\n");
  });

  it("讀不到是 null，別份照讀", () => {
    writeFileSync(join(dir, "2026-12-03.md"), "ok");
    mkdirSync(join(dir, "2026-12-02.md"));
    const c = createFsCache();
    expect(readReport(dir, "2026-12-02", c)).toBeNull();
    expect(readReport(dir, "2026-12-01", c)).toBeNull();
    expect(readReport(dir, "../x", c)).toBeNull();
    expect(readReport(dir, "2026-12-03", c)).toBe("ok");
  });

  it("太大是 null", () => {
    writeFileSync(join(dir, "2026-12-03.md"), Buffer.alloc(5 * 1024 * 1024 + 1, 97));
    expect(readReport(dir, "2026-12-03", createFsCache())).toBeNull();
  });

  it("簽名沒變時 readFileSync 只呼叫一次，失敗不快取", () => {
    writeFileSync(join(dir, "2026-12-03.md"), "ok");
    let reads = 0;
    const c = createFsCache({
      fs: {
        readFileSync: ((p: string, e: string) => {
          reads += 1;
          return readFileSync(p, e as "utf8");
        }) as typeof readFileSync,
      },
    });
    expect(readReport(dir, "2026-12-03", c)).toBe("ok");
    expect(readReport(dir, "2026-12-03", c)).toBe("ok");
    expect(reads).toBe(1);
  });
});

const TABLE = [
  "# 監控報告",
  "",
  "## 四個量測指標",
  "",
  "| 指標 | 這段期間 | 上一段 |",
  "|---|---|---|",
  "| 交付量 | 12 個 PR | 9 個 PR |",
  "| 人的時間 | 沒有來源 | 沒有來源 |",
  "| token 時間 | 3.2M | 沒有（這是第一份） |",
  "| 判準落差 | 沒有來源 | 沒有來源 |",
  "",
  "## 其他",
].join("\n");

describe("parseMetrics", () => {
  it("固定四筆，順序固定，值原樣", () => {
    const m = parseMetrics(TABLE);
    expect(m.map((x) => x.name)).toEqual(["交付量", "人的時間", "token 時間", "判準落差"]);
    expect(m[0]).toEqual({ name: "交付量", readable: true, current: "12 個 PR", previous: "9 個 PR" });
    expect(m[1]).toEqual({ name: "人的時間", readable: true, current: "沒有來源", previous: "沒有來源" });
    expect(m[2]).toMatchObject({ previous: "沒有（這是第一份）" });
  });

  it("指標順序顛倒也照固定順序；標題前後有空白、表前有別的表", () => {
    const text = [
      "| a | b | c |",
      "|---|---|---|",
      "| 交付量 | 999 | 999 |",
      "",
      "   ## 四個量測指標   ",
      "| 指標 | 這段 | 上段 |",
      "| --- | --- | --- |",
      "| 判準落差 | 1 | 2 |",
      "| 交付量 | 3 | 4 |",
    ].join("\r\n");
    const m = parseMetrics(text);
    expect(m[0]).toMatchObject({ name: "交付量", current: "3" });
    expect(m[3]).toMatchObject({ name: "判準落差", current: "1" });
    expect(m[1]).toEqual({ name: "人的時間", readable: false });
  });

  it("缺一列、某列只有兩欄：該指標 unreadable，其他照常", () => {
    const text = TABLE.replace("| 人的時間 | 沒有來源 | 沒有來源 |\n", "").replace(
      "| 判準落差 | 沒有來源 | 沒有來源 |",
      "| 判準落差 | 1 |",
    );
    const m = parseMetrics(text);
    expect(m[1]).toEqual({ name: "人的時間", readable: false });
    expect(m[3]).toEqual({ name: "判準落差", readable: false });
    expect(m[0]).toMatchObject({ readable: true });
    expect(m[2]).toMatchObject({ readable: true });
  });

  it("沒有標題、標題沒有表、表在別的標題底下：四個都 unreadable", () => {
    const unreadable = (t: string) => parseMetrics(t).every((x) => !x.readable);
    expect(parseMetrics("").length).toBe(4);
    expect(unreadable("")).toBe(true);
    expect(unreadable(TABLE.replace("## 四個量測指標", "## 別的"))).toBe(true);
    expect(unreadable("## 四個量測指標\n\n只有字\n")).toBe(true);
    expect(unreadable(TABLE.replace("## 四個量測指標\n", "## 四個量測指標\n## 另一節\n"))).toBe(true);
  });

  it("<script>、markdown、超長值原樣回", () => {
    const long = "x".repeat(5000);
    const text = TABLE.replace("12 個 PR", "<script>alert(1)</script> **b** [l](http://x)").replace("9 個 PR", long);
    const m = parseMetrics(text)[0]!;
    expect(m).toMatchObject({ current: "<script>alert(1)</script> **b** [l](http://x)", previous: long });
  });
});

describe("computeNext", () => {
  const at = (iso: string) => Date.parse(iso);
  it("latest 為 null 是 none", () => {
    expect(computeNext(null, 7, 0)).toEqual({ state: "none" });
  });
  it("everyDays 不是正整數是 no-interval", () => {
    for (const v of [0, -1, 1.5, "7", undefined, null, NaN]) {
      expect(computeNext("2026-12-03", v, 0)).toEqual({ state: "no-interval", latest: "2026-12-03" });
    }
  });
  it("第 7 天準時，第 8 天逾期 1 天", () => {
    expect(computeNext("2026-12-03", 7, at("2026-12-10T23:59:59.999Z"))).toMatchObject({
      state: "ok",
      next: "2026-12-10",
      overdue_days: 0,
    });
    expect(computeNext("2026-12-03", 7, at("2026-12-11T00:00:00.000Z"))).toMatchObject({ overdue_days: 1 });
    expect(computeNext("2026-12-03", 7, at("2026-12-04T00:00:00Z"))).toMatchObject({ overdue_days: 0 });
    expect(computeNext("2026-12-03", 7, at("2026-12-14T00:00:00Z"))).toMatchObject({ overdue_days: 4, every_days: 7 });
  });
  it("跨月、跨年、閏日", () => {
    expect(computeNext("2026-12-29", 7, 0)).toMatchObject({ next: "2027-01-05" });
    expect(computeNext("2026-11-27", 7, 0)).toMatchObject({ next: "2026-12-04" });
    expect(computeNext("2028-02-25", 7, 0)).toMatchObject({ next: "2028-03-03" });
    expect(computeNext("2027-02-25", 7, 0)).toMatchObject({ next: "2027-03-04" });
  });
});
