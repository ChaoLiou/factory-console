import { describe, expect, it } from "vitest";
import type { LoadKey } from "../../shared/model.ts";
import { GAP_EFFECT, loadGaps } from "./gaps.ts";
import { initialLoad, reduceLoad, type LoadAction } from "./useLoad.ts";

const lines = (actions: LoadAction[]) => actions.reduce((s, a) => reduceLoad(s, a, 1000), initialLoad(0)).lines;
const fail = (key: LoadKey, reason = "壞了"): LoadAction => ({ type: "fail", key, reason });

describe("loadGaps", () => {
  it("specs fail：回規格檔案一項，帶原因與影響", () => {
    expect(loadGaps(lines([fail("specs", "404")]))).toEqual([
      { key: "specs", name: "規格檔案", reason: "404", effect: "可能少列「等你核准規格」的任務" },
    ]);
  });

  it("traces fail：回動作紀錄一項", () => {
    expect(loadGaps(lines([fail("traces")])).map((g) => [g.key, g.name, g.effect])).toEqual([
      ["traces", "動作紀錄", "任務走過哪幾站可能不完整"],
    ]);
  });

  it("兩類都 fail：照 LOAD_KEYS 順序（specs 在前），與事件到的順序無關", () => {
    expect(loadGaps(lines([fail("traces"), fail("specs")])).map((g) => g.key)).toEqual(["specs", "traces"]);
  });

  it("wait、run、done 不回", () => {
    expect(loadGaps(lines([]))).toEqual([]);
    expect(loadGaps(lines([{ type: "run", key: "specs" }, { type: "run", key: "traces" }]))).toEqual([]);
    expect(loadGaps(lines([{ type: "done", key: "specs", total: null }, { type: "done", key: "traces", total: null }]))).toEqual([]);
  });

  it("relations fail 不回", () => {
    expect(loadGaps(lines([fail("relations")]))).toEqual([]);
  });

  it("擋住進入的類 fail 也不回（只看 specs、traces）", () => {
    expect(loadGaps(lines([fail("tasks")]))).toEqual([]);
  });

  it("空的 lines 回空陣列", () => {
    expect(loadGaps([])).toEqual([]);
  });

  it("reason 是 null 時寫「沒有原因文字」", () => {
    const base = lines([fail("specs")]).map((l) => (l.key === "specs" ? { ...l, reason: null } : l));
    expect(loadGaps(base)[0]?.reason).toBe("沒有原因文字");
  });

  it("GAP_EFFECT 只有兩類", () => {
    expect(Object.keys(GAP_EFFECT).sort()).toEqual(["specs", "traces"]);
  });
});
