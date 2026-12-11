import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { PendingGate } from "../../shared/gate-notify.ts";
import type { NotificationItem, NotifyKind } from "../../shared/notify.ts";
import { matchToast, type ToastBatch } from "./matchToast.ts";

const item = (id: string, number: number, kind: NotifyKind, handled: NotificationItem["handled"] = null): NotificationItem =>
  ({ id, number, title: `t${number}`, kind, level: null, from: null, to: null, reason: null, at: "2026-01-01T00:00:00Z", handled }) as unknown as NotificationItem;
const gate = (number: number, g: PendingGate["gate"]): PendingGate => ({
  number,
  title: `t${number}`,
  gate: g,
  key: `${number}:${g}`,
  handling: "owner",
});
const batch = (gates: PendingGate[], problems: number[] = []): ToastBatch => ({ gates, problems });

describe("matchToast", () => {
  it("待補充配 info、其他關卡配 decision、出問題配 problem", () => {
    const items = [item("a", 1, "info"), item("b", 2, "decision"), item("c", 3, "problem"), item("d", 4, "decision")];
    const out = matchToast(batch([gate(1, "待補充"), gate(2, "規格關卡"), gate(4, "待裁決")], [3]), items);
    expect(out.map((i) => i.id)).toEqual(["a", "b", "c", "d"]);
  });

  it("種類不對不配", () => {
    const items = [item("a", 1, "decision"), item("b", 2, "info"), item("c", 3, "done")];
    expect(matchToast(batch([gate(1, "待補充"), gate(2, "驗證關卡")], [3]), items)).toEqual([]);
  });

  it("handled 不是 null 的不配", () => {
    const items = [item("a", 1, "decision", { to: null, at: "2026-01-01T00:00:00Z" } as never)];
    expect(matchToast(batch([gate(1, "審查關卡")]), items)).toEqual([]);
  });

  it("同一個編號有兩個關卡：各配一個，一個候選只配一次", () => {
    const items = [item("new", 1, "decision"), item("old", 1, "decision")];
    expect(matchToast(batch([gate(1, "規格關卡"), gate(1, "驗證關卡")]), items).map((i) => i.id)).toEqual(["new", "old"]);
    expect(matchToast(batch([gate(1, "規格關卡")]), items).map((i) => i.id)).toEqual(["new"]);
    expect(matchToast(batch([gate(1, "規格關卡"), gate(1, "驗證關卡"), gate(1, "待裁決")]), items)).toHaveLength(2);
  });

  it("配不到的不列", () => {
    const items = [item("a", 1, "decision")];
    expect(matchToast(batch([gate(2, "規格關卡")], [9]), items)).toEqual([]);
  });

  it("結果順序照 items，不照 batch", () => {
    const items = [item("x", 5, "decision"), item("y", 3, "problem"), item("z", 1, "decision")];
    const out = matchToast(batch([gate(1, "規格關卡"), gate(5, "驗證關卡")], [3]), items);
    expect(out.map((i) => i.id)).toEqual(["x", "y", "z"]);
  });

  it("batch 空與 items 空都回 []", () => {
    expect(matchToast(batch([]), [item("a", 1, "decision")])).toEqual([]);
    expect(matchToast(batch([gate(1, "規格關卡")], [2]), [])).toEqual([]);
  });

  it("不改輸入", () => {
    const items = [item("a", 1, "decision"), item("b", 2, "problem")];
    const b = batch([gate(1, "規格關卡")], [2]);
    const before = JSON.stringify([items, b]);
    matchToast(b, items);
    expect(JSON.stringify([items, b])).toBe(before);
  });

  it("原始碼不讀時鐘", () => {
    const src = readFileSync(new URL("./matchToast.ts", import.meta.url), "utf8");
    expect(src).not.toContain("Date.now()");
    expect(src).not.toMatch(/new Date\(\)/);
  });
});
