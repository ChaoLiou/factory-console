import { describe, expect, it } from "vitest";
import {
  idPattern,
  isUnread,
  NOTIFY_PAGE_SIZE,
  NOTIFY_WINDOW_DAYS,
  parseCursor,
  READ_IDS_MAX,
  type NotificationItem,
} from "./notify.ts";

const item = (o: Partial<Pick<NotificationItem, "id" | "at" | "handled">> = {}) => ({
  id: "7.decide.100",
  at: "2026-12-01T00:00:10.000Z",
  handled: null,
  ...o,
});
const read = { base: "2026-12-01T00:00:00.000Z", ids: [] as string[] };

describe("常數", () => {
  it("值", () => {
    expect(NOTIFY_PAGE_SIZE).toBe(20);
    expect(NOTIFY_WINDOW_DAYS).toBe(30);
    expect(READ_IDS_MAX).toBe(200);
  });
});

describe("isUnread", () => {
  it("已處理不是未讀", () => {
    expect(isUnread(item({ handled: { to: { type: "closed" }, at: "2026-12-02T00:00:00.000Z" } }), read)).toBe(false);
  });
  it("at 等於 base 不是未讀", () => {
    expect(isUnread(item({ at: read.base }), read)).toBe(false);
    expect(isUnread(item({ at: "2025-01-01T00:00:00.000Z" }), read)).toBe(false);
  });
  it("編號在已讀裡不是未讀", () => {
    expect(isUnread(item(), { ...read, ids: ["7.decide.100"] })).toBe(false);
  });
  it("其餘是未讀", () => {
    expect(isUnread(item(), read)).toBe(true);
    expect(isUnread(item(), { ...read, ids: ["8.decide.100"] })).toBe(true);
  });
});

describe("parseCursor", () => {
  it("合格", () => {
    expect(parseCursor("2026-12-01T00:00:10.000Z|7.decide.100")).toEqual({
      at: "2026-12-01T00:00:10.000Z",
      id: "7.decide.100",
    });
    expect(parseCursor("2026-12-01T00:00:10Z|7.done.1")).not.toBeNull();
  });
  it.each([
    "",
    "|",
    "2026-12-01T00:00:10.000Z",
    "2026-12-01T00:00:10.000Z|",
    "2026-12-01T00:00:10.000Z|nope",
    "yesterday|7.decide.100",
    "2026-13-45T00:00:10.000Z|7.decide.100",
    "2026-12-01T00:00:10.000Z|7.decide.100|x",
    "2026-12-01 00:00:10|7.decide.100",
  ])("不合格回 null：%s", (s) => {
    expect(parseCursor(s)).toBeNull();
  });
});

describe("idPattern", () => {
  it("合格", () => {
    for (const k of ["spec", "review", "verify", "decide", "info", "problem", "done"]) {
      expect(idPattern.test(`12.${k}.1700000000`)).toBe(true);
    }
  });
  it.each(["12.decide", "decide.1", "12..1", "12.other.1", "12.decide.1x", "12.decide.1 ", " 12.decide.1", "12.decide.1.2", "a.decide.1", "12.decide.1\n"])(
    "擋掉 %j",
    (s) => {
      expect(idPattern.test(s)).toBe(false);
    },
  );
});
