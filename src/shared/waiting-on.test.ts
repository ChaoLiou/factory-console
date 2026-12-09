import { describe, expect, it } from "vitest";
import type { Box, Place, Relations, TaskState } from "./model.ts";
import { waitingOn, type RelationsInput } from "./waiting-on.ts";

const place = (over: Partial<Place> = {}): Place => ({
  box: "實作",
  state: "queued",
  since: null,
  blocker_station: true,
  stopped_from: null,
  ...over,
});

interface T {
  number: number;
  state: "open" | "closed";
  place: Place | null;
}
const open = (number: number, over: Partial<Place> = {}): T => ({ number, state: "open", place: place(over) });
const closed = (number: number): T => ({ number, state: "closed", place: null });

const rel = (o: Partial<Relations> = {}): Relations => ({
  status: "ok",
  parent: null,
  children: [],
  blocked_by: [],
  blocked_by_unlisted: [],
  blocks: [],
  mentioned_by: [],
  ...o,
});
const loaded = (relations: Record<number, Relations>): RelationsInput => ({ phase: "loaded", status: "ok", relations });

const numbers = (v: ReturnType<typeof waitingOn>) => (v.kind === "waiting" ? v.blockers.map((b) => b.number) : v);

describe("waitingOn 情況表", () => {
  it("自己擋：在等，via 是 self，box 是擋住者現在的框", () => {
    const all = [open(7), open(3, { box: "審查" as Box, state: "running" as TaskState })];
    const v = waitingOn(all[0]!, loaded({ 7: rel({ blocked_by: [3] }), 3: rel() }), all);
    expect(v).toEqual({ kind: "waiting", blockers: [{ number: 3, via: "self", box: "審查" }] });
  });

  it("主任務擋：via 是 parent，帶主任務編號", () => {
    const all = [open(7), open(5, { box: "規格關卡", state: "waiting" }), open(2)];
    const v = waitingOn(all[0]!, loaded({ 7: rel({ parent: 5 }), 5: rel({ blocked_by: [2] }), 2: rel() }), all);
    expect(v).toEqual({ kind: "waiting", blockers: [{ number: 2, via: "parent", parent: 5, box: "實作" }] });
  });

  it("擋住者已關：不在等", () => {
    const all = [open(7), closed(3)];
    expect(waitingOn(all[0]!, loaded({ 7: rel({ blocked_by: [3] }), 3: rel() }), all)).toEqual({ kind: "free" });
  });

  it("擋住者一關一開：只留開著的", () => {
    const all = [open(7), closed(3), open(4)];
    expect(numbers(waitingOn(all[0]!, loaded({ 7: rel({ blocked_by: [3, 4] }) }), all))).toEqual([4]);
  });

  it("兩者重疊：自己與主任務擋同一筆，只留一筆，算自己的", () => {
    const all = [open(7), open(5), open(2)];
    const v = waitingOn(all[0]!, loaded({ 7: rel({ parent: 5, blocked_by: [2] }), 5: rel({ blocked_by: [2] }) }), all);
    expect(v).toEqual({ kind: "waiting", blockers: [{ number: 2, via: "self", box: "實作" }] });
  });

  it("擋住者不在清單：當作還開著，box 是 null", () => {
    const all = [open(7)];
    const v = waitingOn(all[0]!, loaded({ 7: rel({ blocked_by_unlisted: [97] }) }), all);
    expect(v).toEqual({ kind: "waiting", blockers: [{ number: 97, via: "self", box: null }] });
  });

  it("擋住者是自己：丟掉", () => {
    const all = [open(7)];
    expect(waitingOn(all[0]!, loaded({ 7: rel({ blocked_by: [7], blocked_by_unlisted: [7] }) }), all)).toEqual({ kind: "free" });
  });

  it("擋住者重複：只有一筆", () => {
    const all = [open(7), open(3)];
    const v = waitingOn(all[0]!, loaded({ 7: rel({ blocked_by: [3, 3], blocked_by_unlisted: [3] }) }), all);
    expect(numbers(v)).toEqual([3]);
  });

  it("主任務自己是擋住者（主任務被這一筆擋）：丟掉", () => {
    const all = [open(7), open(5)];
    expect(waitingOn(all[0]!, loaded({ 7: rel({ parent: 5 }), 5: rel({ blocked_by: [7] }) }), all)).toEqual({ kind: "free" });
  });

  it("擋住者由小到大", () => {
    const all = [open(7), open(9), open(3)];
    expect(numbers(waitingOn(all[0]!, loaded({ 7: rel({ blocked_by: [9, 3] }) }), all))).toEqual([3, 9]);
  });

  it("沒有擋住者：free", () => {
    const all = [open(7)];
    expect(waitingOn(all[0]!, loaded({ 7: rel() }), all)).toEqual({ kind: "free" });
  });
});

describe("站", () => {
  const withBlocker = (p: Partial<Place>) => {
    const all = [open(7, p), open(3)];
    return waitingOn(all[0]!, loaded({ 7: rel({ blocked_by: [3] }) }), all);
  };

  it("blocker_station 為假：永遠 free，不管擋住者（規格 requirements、非實作站）", () => {
    expect(withBlocker({ box: "規格", blocker_station: false })).toEqual({ kind: "free" });
    expect(withBlocker({ box: "審查", blocker_station: false })).toEqual({ kind: "free" });
  });

  it("blocker_station 為假：連 phase 是 loading 或 failed 也是 free", () => {
    const t = open(7, { blocker_station: false });
    expect(waitingOn(t, { phase: "loading" }, [t])).toEqual({ kind: "free" });
    expect(waitingOn(t, { phase: "failed", reason: "x" }, [t])).toEqual({ kind: "free" });
  });

  it("規格 implementing 以外的規格站（blocker_station 為真）：會判在等", () => {
    expect(numbers(withBlocker({ box: "規格", blocker_station: true }))).toEqual([3]);
  });

  it("只有 queued 的任務被分類：running 與 waiting 一律 free", () => {
    expect(withBlocker({ state: "running" })).toEqual({ kind: "free" });
    expect(withBlocker({ state: "waiting" })).toEqual({ kind: "free" });
  });

  it("沒有 place（已關掉）：free", () => {
    expect(waitingOn({ number: 7, place: null }, loaded({ 7: rel({ blocked_by: [3] }) }), [])).toEqual({ kind: "free" });
  });
});

describe("讀不到", () => {
  const t = open(7);
  const all = [t, open(3)];

  it("關係還沒讀到（loading）：pending，不當成沒在等", () => {
    expect(waitingOn(t, { phase: "loading" }, all)).toEqual({ kind: "pending" });
  });

  it("整批失敗（failed）：unknown，帶原因", () => {
    expect(waitingOn(t, { phase: "failed", reason: "502" }, all)).toEqual({ kind: "unknown", reason: "502" });
  });

  it("沒有憑證：unknown", () => {
    const v = waitingOn(t, { phase: "loaded", status: "no-credential", relations: {} }, all);
    expect(v.kind).toBe("unknown");
  });

  it("這一筆 unreadable：unknown", () => {
    const v = waitingOn(t, loaded({ 7: rel({ status: "unreadable", reason: "GitHub 說不行" }) }), all);
    expect(v).toEqual({ kind: "unknown", reason: "GitHub 說不行" });
  });

  it("回應裡沒有這一筆：unknown", () => {
    expect(waitingOn(t, loaded({}), all).kind).toBe("unknown");
  });

  it("主任務的關係讀不到：unknown，就算自己有擋住者", () => {
    const v = waitingOn(t, loaded({ 7: rel({ parent: 5, blocked_by: [3] }), 5: rel({ status: "unreadable" }) }), all);
    expect(v.kind).toBe("unknown");
  });

  it("主任務不在回應裡：unknown", () => {
    expect(waitingOn(t, loaded({ 7: rel({ parent: 5 }) }), all).kind).toBe("unknown");
  });
});
