import { describe, expect, it } from "vitest";
import type { LabelEvent, Relations, Task } from "./model.ts";
import { historyOf, relatedCards, type RelatedState } from "./related.ts";

const task = (number: number, label_events: LabelEvent[] = []): Task => ({ number, label_events }) as Task;
const rel = (o: Partial<Relations> = {}): Relations => ({
  status: "ok", parent: null, children: [], blocked_by: [], blocked_by_unlisted: [], blocks: [], mentioned_by: [], ...o,
});
const self = task(10);
const cardsOf = (s: RelatedState) => {
  if (s.kind !== "cards") throw new Error(`不是 cards：${s.kind}`);
  return s.cards;
};

describe("relatedCards 五種關聯", () => {
  it("五種各自成立，kinds 與編號對", () => {
    const s = relatedCards(
      self,
      rel({ parent: 1, children: [2], blocked_by: [3], blocks: [4], mentioned_by: [5] }),
      [],
    );
    expect(cardsOf(s).map((c) => [c.number, c.kinds])).toEqual([
      [1, ["parent"]], [2, ["child"]], [3, ["blocked_by"]], [4, ["blocks"]], [5, ["mentioned_by"]],
    ]);
  });

  it("同一編號兩種合成一張，kinds 兩個，順序固定", () => {
    const s = relatedCards(self, rel({ blocks: [7], blocked_by: [7] }), []);
    expect(cardsOf(s)).toHaveLength(1);
    expect(cardsOf(s)[0]).toMatchObject({ number: 7, kinds: ["blocked_by", "blocks"] });
  });

  it("互相擋住：一張卡、兩個種類", () => {
    const s = relatedCards(self, rel({ blocked_by: [8], blocks: [8] }), [task(8)]);
    expect(cardsOf(s).map((c) => c.kinds)).toEqual([["blocked_by", "blocks"]]);
  });

  it("編號等於自己的丟掉；只剩自己就是 empty", () => {
    expect(cardsOf(relatedCards(self, rel({ parent: 10, children: [10, 11] }), [])).map((c) => c.number)).toEqual([11]);
    expect(relatedCards(self, rel({ parent: 10 }), [])).toEqual({ kind: "empty" });
  });

  it("task 找得到是那一筆，找不到是 null", () => {
    const known = task(2);
    const cards = cardsOf(relatedCards(self, rel({ children: [2, 3] }), [known]));
    expect(cards[0]?.task).toBe(known);
    expect(cards[1]?.task).toBeNull();
  });

  it("排序：先看第一種的固定順序，同種之內編號由小到大，與輸入順序無關", () => {
    const s = relatedCards(self, rel({ children: [9, 3, 5], mentioned_by: [1], parent: 20 }), []);
    expect(cardsOf(s).map((c) => c.number)).toEqual([20, 3, 5, 9, 1]);
    const again = relatedCards(self, rel({ children: [5, 9, 3], mentioned_by: [1], parent: 20 }), []);
    expect(again).toEqual(s);
  });

  it("三十筆不截斷", () => {
    const children = Array.from({ length: 30 }, (_, i) => 100 + i);
    expect(cardsOf(relatedCards(self, rel({ children }), []))).toHaveLength(30);
  });

  it("不讀內文裡的 #N", () => {
    const t = { ...self, body: "見 #55 與 #56" } as Task;
    expect(relatedCards(t, rel(), [])).toEqual({ kind: "empty" });
  });
});

describe("relatedCards 狀態", () => {
  it("undefined 與 loading 都是 loading", () => {
    expect(relatedCards(self, undefined, [])).toEqual({ kind: "loading" });
    expect(relatedCards(self, { status: "loading" }, [])).toEqual({ kind: "loading" });
  });

  it("unreadable 帶原因", () => {
    expect(relatedCards(self, rel({ status: "unreadable", reason: "壞了" }), [])).toEqual({ kind: "unreadable", reason: "壞了" });
  });

  it("unreadable 沒給原因是空字串", () => {
    expect(relatedCards(self, rel({ status: "unreadable" }), [])).toEqual({ kind: "unreadable", reason: "" });
  });

  it("no-credential", () => {
    expect(relatedCards(self, rel({ status: "no-credential" }), [])).toEqual({ kind: "no-credential" });
  });

  it("ok 而全空是 empty", () => {
    expect(relatedCards(self, rel(), [])).toEqual({ kind: "empty" });
  });

  it("status 不是 ok 時，塞了資料也不出卡", () => {
    const stuffed = { parent: 1, children: [2], blocked_by: [3], blocks: [4], mentioned_by: [5] };
    expect(relatedCards(self, rel({ status: "unreadable", reason: "x", ...stuffed }), []).kind).toBe("unreadable");
    expect(relatedCards(self, rel({ status: "no-credential", ...stuffed }), []).kind).toBe("no-credential");
  });
});

describe("historyOf", () => {
  const ev = (label: string, at: string): LabelEvent => ({ label, action: "labeled", at, actor: "o" });

  it("由舊到新", () => {
    const t = task(1, [ev("c", "2026-01-03T00:00:00Z"), ev("a", "2026-01-01T00:00:00Z"), ev("b", "2026-01-02T00:00:00Z")]);
    expect(historyOf(t).map((e) => e.label)).toEqual(["a", "b", "c"]);
  });

  it("at 相同保持原順序", () => {
    const t = task(1, [ev("x", "2026-01-01T00:00:00Z"), ev("y", "2026-01-01T00:00:00Z"), ev("z", "2026-01-01T00:00:00Z")]);
    expect(historyOf(t).map((e) => e.label)).toEqual(["x", "y", "z"]);
  });

  it("空是 []，而且不動原陣列", () => {
    expect(historyOf(task(1))).toEqual([]);
    const events = [ev("b", "2026-01-02T00:00:00Z"), ev("a", "2026-01-01T00:00:00Z")];
    historyOf(task(1, events));
    expect(events.map((e) => e.label)).toEqual(["b", "a"]);
  });
});
