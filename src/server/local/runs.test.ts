import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readRuns } from "./runs.ts";

let dir: string;
const savedTz = process.env.TZ;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "runs-"));
  process.env.TZ = "UTC";
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  if (savedTz === undefined) delete process.env.TZ;
  else process.env.TZ = savedTz;
});

function put(name: string, content = "{}\n") {
  writeFileSync(join(dir, name), content);
}

describe("readRuns 檔名", () => {
  it("讀出任務、站與 ISO UTC 時間", () => {
    put("20261209-101530-fac-implement-437.jsonl");
    expect(readRuns(dir)).toEqual({
      ok: true,
      runs: [{ task: 437, station: "實作", started_at: "2026-12-09T10:15:30.000Z" }],
    });
  });

  it("壞檔名略過", () => {
    put("garbage.jsonl");
    put("20261209-101530-fac-implement.jsonl");
    put("20261209-1015-fac-implement-1.jsonl");
    put("x20261209-101530-fac-implement-1.jsonl");
    put("20261209-101530-fac-implement-1.jsonl.bak");
    expect(readRuns(dir).runs).toEqual([]);
  });

  it("不存在的時間略過", () => {
    put("20261309-101530-fac-implement-1.jsonl");
    put("20260231-101530-fac-implement-2.jsonl");
    put("20261209-251530-fac-implement-3.jsonl");
    put("20261209-106030-fac-implement-4.jsonl");
    expect(readRuns(dir).runs).toEqual([]);
  });

  it("空檔略過", () => {
    put("20261209-101530-fac-implement-1.jsonl", "");
    expect(readRuns(dir).runs).toEqual([]);
  });

  it(".recovered.txt 與其他副檔名略過", () => {
    put("20261209-101530-fac-implement-1.recovered.txt");
    put("20261209-101530-fac-implement-2.txt");
    put("20261209-101530-fac-implement-3.json");
    expect(readRuns(dir).runs).toEqual([]);
  });

  it("非八站的 skill 略過", () => {
    put("20261209-101530-fac-improve-spec-1.jsonl");
    put("20261209-101530-fac-nope-1.jsonl");
    put("20261209-101530-other-1.jsonl");
    expect(readRuns(dir).runs).toEqual([]);
  });

  it("八站的 skill 都收", () => {
    const skills = ["intake", "triage", "spec", "implement", "review", "verify", "ship", "monitor"];
    skills.forEach((s, i) => put(`20261209-1015${String(10 + i)}-fac-${s}-5.jsonl`));
    expect(readRuns(dir).runs.map((r) => r.station).sort()).toEqual(
      ["入口", "分辨", "規格", "實作", "審查", "驗證", "上線", "監控"].sort(),
    );
  });

  it("符號連結略過，連到目錄裡的真檔也是", () => {
    put("real.bin", "data");
    symlinkSync(join(dir, "real.bin"), join(dir, "20261209-101530-fac-implement-1.jsonl"));
    expect(readRuns(dir).runs).toEqual([]);
  });

  it("名字像 .jsonl 的目錄略過", () => {
    mkdirSync(join(dir, "20261209-101530-fac-implement-1.jsonl"));
    expect(readRuns(dir).runs).toEqual([]);
  });
});

describe("readRuns 同站多份", () => {
  it("同一筆任務同一站只留開始時間最晚的", () => {
    put("20261209-090000-fac-implement-7.jsonl");
    put("20261209-120000-fac-implement-7.jsonl");
    put("20261209-100000-fac-implement-7.jsonl");
    expect(readRuns(dir).runs).toEqual([{ task: 7, station: "實作", started_at: "2026-12-09T12:00:00.000Z" }]);
  });

  it("最晚的那份是空檔時，留下次晚的非空檔", () => {
    put("20261209-090000-fac-implement-7.jsonl");
    put("20261209-120000-fac-implement-7.jsonl", "");
    expect(readRuns(dir).runs).toEqual([{ task: 7, station: "實作", started_at: "2026-12-09T09:00:00.000Z" }]);
  });

  it("不同任務、不同站各留一筆", () => {
    put("20261209-090000-fac-implement-7.jsonl");
    put("20261209-090000-fac-review-7.jsonl");
    put("20261209-090000-fac-implement-8.jsonl");
    expect(readRuns(dir).runs).toHaveLength(3);
  });

  it("結果的順序固定：任務、站、時間", () => {
    put("20261209-090000-fac-review-8.jsonl");
    put("20261209-090000-fac-implement-8.jsonl");
    put("20261209-090000-fac-implement-7.jsonl");
    expect(readRuns(dir).runs.map((r) => `${r.task}${r.station}`)).toEqual(["7實作", "8實作", "8審查"]);
  });
});

describe("readRuns 時區", () => {
  it("本地時間轉成正確的 ISO UTC（UTC+8）", () => {
    process.env.TZ = "Asia/Taipei";
    put("20261209-101530-fac-implement-1.jsonl");
    expect(readRuns(dir).runs[0]!.started_at).toBe("2026-12-09T02:15:30.000Z");
  });

  it("本地時間轉成正確的 ISO UTC（UTC-5）", () => {
    process.env.TZ = "America/New_York";
    put("20261209-101530-fac-implement-1.jsonl");
    expect(readRuns(dir).runs[0]!.started_at).toBe("2026-12-09T15:15:30.000Z");
  });
});

describe("readRuns 目錄", () => {
  it("目錄讀不到回 ok: false 與空的 runs", () => {
    expect(readRuns(join(dir, "nope"))).toEqual({ ok: false, runs: [] });
  });

  it("路徑是檔案不是目錄回 ok: false", () => {
    put("a.jsonl");
    expect(readRuns(join(dir, "a.jsonl"))).toEqual({ ok: false, runs: [] });
  });

  it("空目錄是 ok: true", () => {
    expect(readRuns(dir)).toEqual({ ok: true, runs: [] });
  });
});

describe("runs.ts 原始碼", () => {
  const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "runs.ts"), "utf8");
  it("沒有 readFile", () => {
    expect(src).not.toMatch(/readFile/);
    expect(src).not.toMatch(/createReadStream/);
    expect(src).not.toMatch(/openSync/);
  });
  it("沒有寫入的呼叫", () => {
    expect(src).not.toMatch(/writeFile|appendFile|mkdir|unlink|rmSync|rename|copyFile|truncate|createWriteStream|symlink\(/);
  });
});
