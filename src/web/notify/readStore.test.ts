// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOTIFY_WINDOW_DAYS, READ_IDS_MAX, type ReadState } from "../../shared/notify.ts";
import { dropOldKeys, markAllRead, markRead, READ_KEY, readState, writeState } from "./readStore.ts";

const NOW = "2026-12-10T00:00:00.000Z";
const NOW_SEC = Date.parse(NOW) / 1000;
const id = (n: number, sec: number): string => `${n}.decide.${sec}`;

beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("readState：第一次", () => {
  const first = { base: NOW, ids: [] };

  it("key 是 console-bell-read-v2", () => {
    expect(READ_KEY).toBe("console-bell-read-v2");
  });
  it("沒有值：base 是傳進來的 now，ids 空", () => {
    expect(readState(NOW)).toEqual(first);
  });
  it("壞 JSON", () => {
    localStorage.setItem(READ_KEY, "{oops");
    expect(readState(NOW)).toEqual(first);
  });
  it("形狀不對", () => {
    for (const v of [
      "[]",
      "null",
      JSON.stringify({ base: 1, ids: [] }),
      JSON.stringify({ base: "不是時間", ids: [] }),
      JSON.stringify({ base: NOW, ids: "x" }),
      JSON.stringify({ base: NOW, ids: [id(1, 5), "亂寫"] }),
    ]) {
      localStorage.setItem(READ_KEY, v);
      expect(readState(NOW)).toEqual(first);
    }
  });
  it("getItem 丟錯", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    expect(readState(NOW)).toEqual(first);
  });
  it("第一次會寫一次新 key", () => {
    readState(NOW);
    expect(JSON.parse(localStorage.getItem(READ_KEY) ?? "")).toEqual(first);
  });
  it("有合法的值就原樣讀回，不用 now", () => {
    const s: ReadState = { base: "2026-12-01T00:00:00.000Z", ids: [id(1, 100)] };
    localStorage.setItem(READ_KEY, JSON.stringify(s));
    expect(readState(NOW)).toEqual(s);
  });
});

describe("writeState", () => {
  it("setItem 丟錯不丟出去", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    expect(() => writeState({ base: NOW, ids: [] })).not.toThrow();
  });
  it("寫了讀得回；localStorage 只多一個 key；沒有 token", () => {
    const s: ReadState = { base: NOW, ids: [id(1, NOW_SEC - 10)] };
    writeState(s);
    expect(readState("2000-01-01T00:00:00.000Z")).toEqual(s);
    expect(localStorage.length).toBe(1);
    expect(localStorage.key(0)).toBe(READ_KEY);
    expect((localStorage.getItem(READ_KEY) ?? "").toLowerCase()).not.toContain("token");
  });
});

describe("markRead", () => {
  const s0: ReadState = { base: "2026-12-01T00:00:00.000Z", ids: [] };

  it("加進去", () => {
    const a = id(1, NOW_SEC - 60);
    expect(markRead(s0, a, NOW).ids).toEqual([a]);
  });
  it("去重", () => {
    const a = id(1, NOW_SEC - 60);
    const once = markRead(s0, a, NOW);
    expect(markRead(once, a, NOW).ids).toEqual([a]);
  });
  it("不改輸入，base 不變", () => {
    const a = id(1, NOW_SEC - 60);
    const out = markRead(s0, a, NOW);
    expect(s0.ids).toEqual([]);
    expect(out.base).toBe(s0.base);
  });
  it("超過 200 筆切掉最舊的那一端", () => {
    let s = s0;
    for (let i = 0; i < READ_IDS_MAX + 5; i++) s = markRead(s, id(i, NOW_SEC - 60), NOW);
    expect(s.ids.length).toBe(READ_IDS_MAX);
    expect(s.ids[0]).toBe(id(5, NOW_SEC - 60));
    expect(s.ids.at(-1)).toBe(id(READ_IDS_MAX + 4, NOW_SEC - 60));
  });
  it("丟掉超過 30 天的編號，剛好 30 天留著", () => {
    const edge = NOW_SEC - NOTIFY_WINDOW_DAYS * 86400;
    const keep = id(1, edge);
    const drop = id(2, edge - 1);
    const out = markRead({ base: s0.base, ids: [keep, drop] }, id(3, NOW_SEC - 5), NOW);
    expect(out.ids).toEqual([keep, id(3, NOW_SEC - 5)]);
  });
});

describe("markAllRead", () => {
  it("base 是 server 時間，ids 清空", () => {
    const out = markAllRead({ base: "2026-12-01T00:00:00.000Z", ids: [id(1, 5)] }, "2026-12-10T08:00:00.000Z");
    expect(out).toEqual({ base: "2026-12-10T08:00:00.000Z", ids: [] });
  });
});

describe("dropOldKeys", () => {
  it("只對兩個舊 key 呼叫 removeItem，沒有 getItem", () => {
    const rm = vi.spyOn(Storage.prototype, "removeItem");
    const get = vi.spyOn(Storage.prototype, "getItem");
    dropOldKeys();
    expect(rm.mock.calls.map((c) => c[0]).sort()).toEqual(["console-bell-seen", "console-skipped-gates"]);
    expect(get).not.toHaveBeenCalled();
  });
  it("removeItem 丟錯不丟出去", () => {
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("denied");
    });
    expect(() => dropOldKeys()).not.toThrow();
  });
  it("第一次寫新 key 時會清舊 key", () => {
    localStorage.setItem("console-skipped-gates", "[]");
    localStorage.setItem("console-bell-seen", "x");
    readState(NOW);
    expect(localStorage.getItem("console-skipped-gates")).toBeNull();
    expect(localStorage.getItem("console-bell-seen")).toBeNull();
  });
});

describe("原始碼", () => {
  it("沒有 Date.now() 與無參數 new Date()", () => {
    const src = readFileSync(join(import.meta.dirname, "readStore.ts"), "utf8");
    expect(src).not.toMatch(/Date\.now\(/);
    expect(src).not.toMatch(/new Date\(\s*\)/);
  });
});
