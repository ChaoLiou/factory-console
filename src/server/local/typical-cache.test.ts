import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTypicalCache } from "./typical-cache.ts";
import { readTraceIndex } from "./traces.ts";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "typical-cache-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function trace(name: string, task: number, ms: number) {
  const start = 1_767_225_600_000n * 1_000_000n;
  const end = start + BigInt(ms) * 1_000_000n;
  const attr = (key: string, value: object) => ({ key, value });
  const doc = {
    resourceSpans: [
      {
        scopeSpans: [
          {
            spans: [
              {
                spanId: name,
                startTimeUnixNano: start.toString(),
                endTimeUnixNano: end.toString(),
                attributes: [
                  attr("fac.task", { intValue: String(task) }),
                  attr("fac.skill", { stringValue: "fac-implement" }),
                  attr("fac.result", { stringValue: "success" }),
                ],
              },
            ],
          },
        ],
      },
    ],
  };
  writeFileSync(join(dir, `${name}.json`), JSON.stringify(doc));
}

function counting() {
  const state = { calls: 0 };
  const read: typeof readTraceIndex = (d) => {
    state.calls += 1;
    return readTraceIndex(d);
  };
  return { state, read };
}

describe("createTypicalCache", () => {
  it("簽名不變連打兩次只讀一次", () => {
    trace("a", 1, 60_000);
    trace("b", 2, 120_000);
    trace("c", 3, 180_000);
    const { state, read } = counting();
    const cache = createTypicalCache(dir, read);
    expect(cache.get()).toEqual({ 實作: 120_000 });
    expect(cache.get()).toEqual({ 實作: 120_000 });
    expect(state.calls).toBe(1);
  });

  it("新增一個檔之後下一次結果反映它", () => {
    trace("a", 1, 60_000);
    trace("b", 2, 120_000);
    trace("c", 3, 180_000);
    const { state, read } = counting();
    const cache = createTypicalCache(dir, read);
    expect(cache.get()).toEqual({ 實作: 120_000 });
    trace("d", 4, 600_000);
    expect(cache.get()).toEqual({ 實作: 150_000 });
    expect(state.calls).toBe(2);
  });

  it("改既有檔的內容與大小之後下一次結果反映它", () => {
    trace("a", 1, 60_000);
    trace("b", 2, 120_000);
    trace("c", 3, 180_000);
    const { state, read } = counting();
    const cache = createTypicalCache(dir, read);
    expect(cache.get()).toEqual({ 實作: 120_000 });
    trace("b", 2, 99_999_000);
    expect(cache.get()).toEqual({ 實作: 180_000 });
    expect(state.calls).toBe(2);
  });

  it("只有 mtime 變也重算", () => {
    trace("a", 1, 60_000);
    const { state, read } = counting();
    const cache = createTypicalCache(dir, read);
    cache.get();
    const t = new Date(Date.now() + 5000);
    utimesSync(join(dir, "a.json"), t, t);
    cache.get();
    expect(state.calls).toBe(2);
  });

  it("目錄不存在回 {} 不丟錯，也不快取失敗", () => {
    const missing = join(dir, "nope");
    const { state, read } = counting();
    const cache = createTypicalCache(missing, read);
    expect(cache.get()).toEqual({});
    expect(cache.get()).toEqual({});
    expect(state.calls).toBe(0);
    mkdirSync(missing);
    writeFileSync(join(missing, "x.json"), "{}");
    cache.get();
    expect(state.calls).toBe(1);
  });

  it("非 .json 的檔不影響簽名", () => {
    trace("a", 1, 60_000);
    const { state, read } = counting();
    const cache = createTypicalCache(dir, read);
    cache.get();
    writeFileSync(join(dir, "note.txt"), "x");
    cache.get();
    expect(state.calls).toBe(1);
  });
});
