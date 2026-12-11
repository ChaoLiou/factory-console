import { describe, expect, it } from "vitest";
import type { Relations, Task } from "../../shared/model.ts";
import { CLOSED, CYCLE, UNREADABLE_BOX, WAITING, graph, openBlockers } from "./graph.ts";
import type { RelationView } from "./useRelations.ts";

const task = (number: number, state: "open" | "closed" = "open"): Pick<Task, "number" | "title" | "state"> => ({
  number,
  title: `範例：${number}`,
  state,
});
const rel = (o: Partial<Relations>): RelationView => ({
  status: "ok",
  parent: null,
  children: [],
  blocked_by: [],
  blocked_by_unlisted: [],
  blocks: [],
  mentioned_by: [],
  ...o,
});
const box = (g: ReturnType<typeof graph>, n: number) => g.boxes.find((b) => b.number === n)!;

describe("openBlockers", () => {
  it("只列在清單裡而且還開著的，照編號由小到大", () => {
    const tasks = [task(1), task(2, "closed"), task(3), task(4)];
    expect(openBlockers([3, 2, 1, 99], tasks)).toEqual([1, 3]);
  });
  it("全部已關掉就是空的", () => {
    expect(openBlockers([2], [task(2, "closed")])).toEqual([]);
  });
});

describe("graph：框與箭頭", () => {
  it("沒有任何先後關係：沒有框也沒有箭頭", () => {
    const g = graph([task(1), task(2)], { 1: rel({}), 2: rel({}) });
    expect(g.boxes).toEqual([]);
    expect(g.edges).toEqual([]);
  });

  it("每一組先後一條箭頭，從擋住者指向等待中的；框只含出現在先後裡的任務", () => {
    const tasks = [task(1), task(2), task(3), task(4)];
    const g = graph(tasks, { 1: rel({}), 2: rel({ blocked_by: [1] }), 3: rel({ blocked_by: [1, 2] }), 4: rel({}) });
    expect(g.edges.map((e) => [e.fromNumber, e.toNumber])).toEqual([
      [1, 2],
      [1, 3],
      [2, 3],
    ]);
    expect(g.boxes.map((b) => b.number)).toEqual([1, 2, 3]);
  });

  it("已關掉的擋住者箭頭也畫，那一筆框標「已關掉」，等待中的那一筆沒有「等待中」", () => {
    const tasks = [task(4, "closed"), task(6)];
    const g = graph(tasks, { 4: rel({}), 6: rel({ blocked_by: [4] }) });
    expect(g.edges).toHaveLength(1);
    expect(g.edges[0]!.look).toBe("closed");
    expect(box(g, 4).marks).toEqual([CLOSED]);
    expect(box(g, 6).marks).toEqual([]);
  });

  it("有還開著的擋住者：標「等待中」，箭頭是開著的樣子", () => {
    const tasks = [task(9), task(13)];
    const g = graph(tasks, { 9: rel({}), 13: rel({ blocked_by: [9] }) });
    expect(box(g, 13).marks).toEqual([WAITING]);
    expect(box(g, 9).marks).toEqual([]);
    expect(g.edges[0]!.look).toBe("open");
  });

  it("不在清單裡的擋住者不畫", () => {
    const g = graph([task(2)], { 2: rel({ blocked_by: [99] }) });
    expect(g.boxes).toEqual([]);
    expect(g.edges).toEqual([]);
  });

  it("同一組先後只畫一條", () => {
    const g = graph([task(1), task(2)], { 1: rel({}), 2: rel({ blocked_by: [1, 1] }) });
    expect(g.edges).toHaveLength(1);
  });
});

describe("graph：位置照層次", () => {
  const tasks = [task(1), task(2), task(3), task(4), task(5)];
  const g = graph(tasks, {
    1: rel({}),
    2: rel({}),
    3: rel({ blocked_by: [2, 1] }),
    4: rel({ blocked_by: [3] }),
    5: rel({ blocked_by: [1] }),
  });

  it("沒有擋住者的在最左，每多一層往右一格", () => {
    expect(box(g, 1).x).toBe(box(g, 2).x);
    expect(box(g, 3).x).toBeGreaterThan(box(g, 1).x);
    expect(box(g, 4).x).toBeGreaterThan(box(g, 3).x);
    expect(box(g, 5).x).toBe(box(g, 3).x);
  });

  it("同層由編號小到大由上往下", () => {
    expect(box(g, 1).y).toBeLessThan(box(g, 2).y);
    expect(box(g, 3).y).toBeLessThan(box(g, 5).y);
  });

  it("輸入順序不影響輸出", () => {
    const rev = graph([...tasks].reverse(), {
      5: rel({ blocked_by: [1] }),
      4: rel({ blocked_by: [3] }),
      3: rel({ blocked_by: [1, 2] }),
      2: rel({}),
      1: rel({}),
    });
    expect(rev).toEqual(g);
  });

  it("全部框都在範圍內", () => {
    for (const b of g.boxes) {
      expect(b.x + b.width).toBeLessThanOrEqual(g.width);
      expect(b.y + b.height).toBeLessThanOrEqual(g.height);
    }
  });
});

describe("graph：成環", () => {
  it("函式會結束，環上的框標「先後成環」，環外的不標", () => {
    const tasks = [task(1), task(2), task(3)];
    const g = graph(tasks, { 1: rel({ blocked_by: [2] }), 2: rel({ blocked_by: [1] }), 3: rel({ blocked_by: [2] }) });
    expect(box(g, 1).marks).toContain(CYCLE);
    expect(box(g, 2).marks).toContain(CYCLE);
    expect(box(g, 3).marks).not.toContain(CYCLE);
    expect(g.edges).toHaveLength(3);
  });

  it("任務擋住自己也會結束", () => {
    const g = graph([task(1)], { 1: rel({ blocked_by: [1] }) });
    expect(box(g, 1).marks).toContain(CYCLE);
  });
});

describe("graph：讀不到", () => {
  it("讀不到的任務不畫它自己的箭頭，框上標「關係讀不到」，不是普通框", () => {
    const tasks = [task(1), task(2), task(3)];
    const g = graph(tasks, {
      1: rel({}),
      2: { status: "unreadable", parent: null, children: [], blocked_by: [1], blocked_by_unlisted: [], blocks: [], mentioned_by: [] },
      3: rel({ blocked_by: [2] }),
    });
    // 2 自己的 blocked_by 不採信，所以沒有 1→2。3 讀得到，所以 2→3 畫。
    expect(g.edges.map((e) => [e.fromNumber, e.toNumber])).toEqual([[2, 3]]);
    expect(box(g, 2).marks).toContain(UNREADABLE_BOX);
    expect(box(g, 3).marks).not.toContain(UNREADABLE_BOX);
    expect(g.boxes.map((b) => b.number)).toEqual([2, 3]);
  });

  it("讀取中與沒有憑證也不採信", () => {
    const g = graph([task(1), task(2)], { 1: { status: "loading" }, 2: { status: "no-credential", parent: null, children: [], blocked_by: [1], blocked_by_unlisted: [], blocks: [], mentioned_by: [] } });
    expect(g.boxes).toEqual([]);
  });
});
