// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SkippedEntry } from "../../shared/skipped.ts";
import { readSeen, readSkipped, SEEN_KEY, SKIPPED_KEY, writeSeen, writeSkipped } from "./skipStore.ts";

const sample: SkippedEntry[] = [
  { number: 1, title: "甲", gate: "審查關卡", reason: "按了知道了", at: "2026-12-09T01:02:03.000Z" },
  { number: 2, title: "乙", gate: "待裁決", reason: "被新的取代", at: "2026-12-09T02:03:04.000Z" },
];

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("skipStore", () => {
  it("key 是 console-skipped-gates", () => {
    expect(SKIPPED_KEY).toBe("console-skipped-gates");
  });

  it("沒有值回 []", () => {
    expect(readSkipped()).toEqual([]);
  });

  it("壞 JSON 回 []，不丟錯", () => {
    localStorage.setItem(SKIPPED_KEY, "{not json");
    expect(readSkipped()).toEqual([]);
  });

  it("不合法的內容回 []", () => {
    localStorage.setItem(SKIPPED_KEY, JSON.stringify([{ number: 1 }]));
    expect(readSkipped()).toEqual([]);
  });

  it("getItem 丟錯回 []，不丟錯", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    expect(readSkipped()).toEqual([]);
  });

  it("setItem 丟錯，writeSkipped 不丟錯", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    expect(() => writeSkipped(sample)).not.toThrow();
  });

  it("寫了讀得回同一份", () => {
    writeSkipped(sample);
    expect(readSkipped()).toEqual(sample);
  });

  it("整個 localStorage 只多一個 key", () => {
    writeSkipped(sample);
    expect(localStorage.length).toBe(1);
    expect(localStorage.key(0)).toBe(SKIPPED_KEY);
  });

  it("已讀時間：key 是 console-bell-seen，沒有值回 null，寫了讀得回", () => {
    expect(SEEN_KEY).toBe("console-bell-seen");
    expect(readSeen()).toBeNull();
    writeSeen("2026-12-09T01:02:03.000Z");
    expect(localStorage.getItem(SEEN_KEY)).toBe("2026-12-09T01:02:03.000Z");
    expect(readSeen()).toBe("2026-12-09T01:02:03.000Z");
  });

  it("getItem 丟錯，readSeen 回 null；setItem 丟錯，writeSeen 不丟錯", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    expect(readSeen()).toBeNull();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    expect(() => writeSeen("x")).not.toThrow();
  });

  it("寫進去的值只有五個欄位，沒有 token", () => {
    writeSkipped(sample);
    const raw = localStorage.getItem(SKIPPED_KEY) ?? "";
    for (const e of JSON.parse(raw)) {
      expect(Object.keys(e).sort()).toEqual(["at", "gate", "number", "reason", "title"]);
    }
    expect(raw.toLowerCase()).not.toContain("token");
  });
});
