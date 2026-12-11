import { describe, expect, it } from "vitest";
import type { PendingGate } from "./gate-notify.ts";
import { addSkipped, hasUnread, parseSkipped, SKIP_LIMIT, type SkippedEntry } from "./skipped.ts";

function gate(number: number, g: PendingGate["gate"] = "審查關卡"): PendingGate {
  return { number, title: `任務 ${number}`, gate: g, key: `${number}:${g}`, handling: "owner" };
}

function entry(number: number, g: SkippedEntry["gate"] = "審查關卡"): SkippedEntry {
  return { number, title: `任務 ${number}`, gate: g, reason: "按了知道了", at: "2026-12-09T01:02:03.000Z" };
}

const AT = "2026-12-10T10:00:00.000Z";

describe("addSkipped", () => {
  it("新的在前，批內順序照 batch，接上舊的", () => {
    const out = addSkipped([entry(1)], [gate(5), gate(6)], "被新的取代", AT);
    expect(out.map((e) => e.number)).toEqual([5, 6, 1]);
    expect(out[0]).toEqual({ number: 5, title: "任務 5", gate: "審查關卡", reason: "被新的取代", at: AT });
  });

  it("同編號同關卡只留新的", () => {
    const out = addSkipped([entry(1), entry(2)], [gate(2)], "被新的取代", AT);
    expect(out.map((e) => e.number)).toEqual([2, 1]);
    expect(out[0].reason).toBe("被新的取代");
  });

  it("同編號不同關卡兩筆都留", () => {
    const out = addSkipped([entry(1, "規格關卡")], [gate(1, "審查關卡")], "按了知道了", AT);
    expect(out).toHaveLength(2);
  });

  it("同一批裡重複的，後出現的丟掉", () => {
    const first = { ...gate(1), title: "先" };
    const second = { ...gate(1), title: "後" };
    const out = addSkipped([], [first, second], "按了知道了", AT);
    expect(out).toHaveLength(1);
    expect(out[0].title).toBe("先");
  });

  it("超過上限從尾端切掉", () => {
    const old = Array.from({ length: SKIP_LIMIT }, (_, i) => entry(100 + i));
    const out = addSkipped(old, [gate(1), gate(2)], "按了知道了", AT);
    expect(out).toHaveLength(SKIP_LIMIT);
    expect(out[0].number).toBe(1);
    expect(out[SKIP_LIMIT - 1].number).toBe(100 + SKIP_LIMIT - 3);
  });

  it("空批次回內容相同的新陣列", () => {
    const list = [entry(1)];
    const out = addSkipped(list, [], "按了知道了", AT);
    expect(out).toEqual(list);
    expect(out).not.toBe(list);
  });

  it("不改輸入", () => {
    const list = [entry(1)];
    const batch = [gate(2)];
    addSkipped(list, batch, "按了知道了", AT);
    expect(list).toEqual([entry(1)]);
    expect(batch).toEqual([gate(2)]);
  });
});

describe("parseSkipped", () => {
  it("合法的原樣回來", () => {
    expect(parseSkipped([entry(1), entry(2)])).toEqual([entry(1), entry(2)]);
  });

  it("非陣列回 []", () => {
    expect(parseSkipped(null)).toEqual([]);
    expect(parseSkipped("x")).toEqual([]);
    expect(parseSkipped({ 0: entry(1) })).toEqual([]);
  });

  it("缺欄位或型別不對，整份回 []", () => {
    const { at: _at, ...noAt } = entry(2);
    expect(parseSkipped([entry(1), noAt])).toEqual([]);
    expect(parseSkipped([{ ...entry(1), number: "1" }])).toEqual([]);
    expect(parseSkipped([null])).toEqual([]);
  });

  it("gate 或 reason 不合法，整份回 []", () => {
    expect(parseSkipped([entry(1), { ...entry(2), gate: "別的關卡" }])).toEqual([]);
    expect(parseSkipped([entry(1), { ...entry(2), reason: "別的原因" }])).toEqual([]);
  });

  it("超過上限只留前 50 筆", () => {
    const many = Array.from({ length: SKIP_LIMIT + 5 }, (_, i) => entry(i + 1));
    const out = parseSkipped(many);
    expect(out).toHaveLength(SKIP_LIMIT);
    expect(out[0].number).toBe(1);
    expect(out[SKIP_LIMIT - 1].number).toBe(SKIP_LIMIT);
  });

  it("多出來的欄位不在回傳裡", () => {
    const out = parseSkipped([{ ...entry(1), token: "secret", extra: 1 }]);
    expect(Object.keys(out[0]).sort()).toEqual(["at", "gate", "number", "reason", "title"]);
  });
});

describe("hasUnread", () => {
  const T = "2026-12-09T03:00:00.000Z";
  it("seenAt 為 null 且清單有東西 → true", () => {
    expect(hasUnread([entry(1)], null)).toBe(true);
  });
  it("清單空 → false（含 seenAt 為 null）", () => {
    expect(hasUnread([], null)).toBe(false);
    expect(hasUnread([], T)).toBe(false);
  });
  it("剛好相等不算未讀", () => {
    expect(hasUnread([{ ...entry(1), at: T }], T)).toBe(false);
  });
  it("有一筆較新就算未讀", () => {
    expect(hasUnread([{ ...entry(1), at: T }, { ...entry(2), at: "2026-12-09T03:00:00.001Z" }], T)).toBe(true);
  });
  it("全部較舊 → false", () => {
    expect(hasUnread([{ ...entry(1), at: "2026-12-09T02:59:59.999Z" }], T)).toBe(false);
  });
});
