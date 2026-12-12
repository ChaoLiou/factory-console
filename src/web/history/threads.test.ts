import { describe, expect, it } from "vitest";
import type { Relations } from "../../shared/model.ts";
import type { RelationsState } from "../relations/useRelations.ts";
import { buildThreads, type HistoryView, type SourceTask, type Thread } from "./threads.ts";

const task = (
  number: number,
  o: { state?: "open" | "closed"; body?: string; closed_at?: string; kind?: string[] } = {},
): SourceTask => ({
  number,
  title: `範例：任務 ${number}`,
  body: o.body ?? "",
  state: o.state ?? "closed",
  kind_labels: o.kind ?? [],
  severity: { level: null, labels: [], conflict: false },
  ...(o.closed_at === undefined ? {} : { closed_at: o.closed_at }),
});
const at = (day: number) => `2026-03-${String(day).padStart(2, "0")}T08:00:00Z`;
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
const loaded = (relations: Record<number, Relations>): RelationsState => ({
  phase: "loaded",
  status: "ok",
  relations,
});
// 每一筆任務都讀得到，只有 parent 有值的才給。
const okFor = (tasks: SourceTask[], parents: Record<number, number> = {}): RelationsState =>
  loaded(Object.fromEntries(tasks.map((t) => [t.number, rel({ parent: parents[t.number] ?? null })])));

function threadsOf(v: HistoryView): Thread[] {
  if (v.kind !== "threads") throw new Error(`不是 threads：${v.kind}`);
  return v.threads;
}
const entryOf = (th: Thread, n: number) => th.entries.find((e) => e.task.number === n)!;

describe("buildThreads：讀取狀態", () => {
  it("只有開著的任務 → empty", () => {
    const tasks = [task(1, { state: "open" }), task(2, { state: "open" })];
    expect(buildThreads(tasks, okFor(tasks))).toEqual({ kind: "empty" });
  });
  it("關係 loading → loading", () => {
    expect(buildThreads([task(1)], { phase: "loading" })).toEqual({ kind: "loading" });
  });
  it("no-credential → flat，任務照列（由新到舊），沒有 threads", () => {
    const tasks = [task(1, { closed_at: at(1) }), task(2, { closed_at: at(3) }), task(3, { state: "open" })];
    const v = buildThreads(tasks, { phase: "loaded", status: "no-credential", relations: {} });
    expect(v.kind).toBe("flat");
    if (v.kind !== "flat") return;
    expect(v.reason).toBe("no-credential");
    expect(v.tasks.map((t) => t.number)).toEqual([2, 1]);
    expect("threads" in v).toBe(false);
  });
  it("整個請求 failed → flat，reason 是 unreadable", () => {
    const tasks = [task(1, { closed_at: at(1) })];
    const v = buildThreads(tasks, { phase: "failed", reason: "502" });
    expect(v).toMatchObject({ kind: "flat", reason: "unreadable" });
    expect("threads" in v).toBe(false);
  });
  it("任一筆已關閉任務 unreadable → flat，任務照列", () => {
    const tasks = [task(1, { closed_at: at(1) }), task(2, { closed_at: at(2) })];
    const v = buildThreads(tasks, loaded({ 1: rel(), 2: rel({ status: "unreadable" }) }));
    expect(v).toMatchObject({ kind: "flat", reason: "unreadable" });
    if (v.kind !== "flat") return;
    expect(v.tasks.map((t) => t.number)).toEqual([2, 1]);
    expect("threads" in v).toBe(false);
  });
  it("回應裡沒有某一筆已關閉任務 → 當 unreadable", () => {
    const tasks = [task(1), task(2)];
    expect(buildThreads(tasks, loaded({ 1: rel() })).kind).toBe("flat");
  });
  it("開著的任務 unreadable 不影響", () => {
    const tasks = [task(1), task(2, { state: "open" })];
    const v = buildThreads(tasks, loaded({ 1: rel(), 2: rel({ status: "unreadable" }) }));
    expect(v.kind).toBe("threads");
  });
});

describe("buildThreads：主單與子單", () => {
  it("主單帶三張子單，子單依編號小到大", () => {
    const tasks = [task(10), task(13), task(11), task(12)];
    const th = threadsOf(buildThreads(tasks, okFor(tasks, { 13: 10, 11: 10, 12: 10 })));
    expect(th).toHaveLength(1);
    expect(th[0]!.id).toBe(10);
    expect(th[0]!.entries).toHaveLength(1);
    expect(th[0]!.entries[0]!.children.map((c) => c.number)).toEqual([11, 12, 13]);
    expect(th[0]!.masters).toBe(1);
    expect(th[0]!.children_count).toBe(3);
  });
  it("沒有子單的主單照樣是一條脈絡", () => {
    const tasks = [task(5)];
    const th = threadsOf(buildThreads(tasks, okFor(tasks)));
    expect(th).toHaveLength(1);
    expect(th[0]!.entries[0]!.children).toEqual([]);
    expect(th[0]!.children_count).toBe(0);
  });
  it("子單的主單還開著 → 它是起點且 open_parent 有值", () => {
    const tasks = [task(1, { state: "open" }), task(2)];
    const th = threadsOf(buildThreads(tasks, okFor(tasks, { 2: 1 })));
    expect(th).toHaveLength(1);
    expect(th[0]!.id).toBe(2);
    expect(th[0]!.entries[0]!.open_parent).toBe(1);
  });
  it("父任務不在清單裡 → 主單，不標 open_parent", () => {
    const tasks = [task(2)];
    const th = threadsOf(buildThreads(tasks, okFor(tasks, { 2: 99 })));
    expect(th[0]!.entries[0]!.open_parent).toBeNull();
  });
  it("子單的子單 → 掛在最上層主單底下", () => {
    const tasks = [task(1), task(2), task(3)];
    const th = threadsOf(buildThreads(tasks, okFor(tasks, { 2: 1, 3: 2 })));
    expect(th).toHaveLength(1);
    expect(th[0]!.entries).toHaveLength(1);
    expect(th[0]!.entries[0]!.task.number).toBe(1);
    expect(th[0]!.entries[0]!.children.map((c) => c.number)).toEqual([2, 3]);
  });
  it("父任務成環不迴圈", () => {
    const tasks = [task(1), task(2)];
    const th = threadsOf(buildThreads(tasks, okFor(tasks, { 1: 2, 2: 1 })));
    expect(th.flatMap((t) => t.entries.map((e) => e.task.number)).sort()).toEqual([1, 2]);
  });
  it("開著的任務不出現在任何脈絡", () => {
    const tasks = [task(1), task(2, { state: "open" })];
    const th = threadsOf(buildThreads(tasks, okFor(tasks)));
    expect(JSON.stringify(th)).not.toContain("任務 2");
  });
});

describe("buildThreads：衍生", () => {
  it("衍生鏈三層 → 同一條脈絡，depth 為 0、1、2", () => {
    const tasks = [
      task(1, { closed_at: at(1) }),
      task(2, { body: "衍生自 #1", closed_at: at(2) }),
      task(3, { body: "衍生自 #2", closed_at: at(3) }),
    ];
    const th = threadsOf(buildThreads(tasks, okFor(tasks)));
    expect(th).toHaveLength(1);
    expect(th[0]!.entries.map((e) => [e.task.number, e.depth])).toEqual([
      [1, 0],
      [2, 1],
      [3, 2],
    ]);
    expect(entryOf(th[0]!, 2)).toMatchObject({ derived_from: 1, derived_here: true, cut: false });
  });
  it("來源是子單 → 接到它的主單", () => {
    const tasks = [task(1), task(2), task(3, { body: "衍生自 #2" })];
    const th = threadsOf(buildThreads(tasks, okFor(tasks, { 2: 1 })));
    expect(th).toHaveLength(1);
    expect(th[0]!.id).toBe(1);
    expect(entryOf(th[0]!, 3)).toMatchObject({ derived_from: 2, derived_here: true, depth: 1 });
  });
  it("來源開著 → 起點，derived_here 為 false", () => {
    const tasks = [task(1, { state: "open" }), task(2, { body: "衍生自 #1" })];
    const th = threadsOf(buildThreads(tasks, okFor(tasks)));
    expect(th).toHaveLength(1);
    expect(th[0]!.entries[0]).toMatchObject({ derived_from: 1, derived_here: false, depth: 0, cut: false });
  });
  it("來源不在清單 → 起點，derived_here 為 false", () => {
    const tasks = [task(2, { body: "衍生自 #99" })];
    const th = threadsOf(buildThreads(tasks, okFor(tasks)));
    expect(th[0]!.entries[0]).toMatchObject({ derived_from: 99, derived_here: false });
  });
  it("互相衍生 → 不迴圈，有一張 cut", () => {
    const tasks = [task(1, { body: "衍生自 #2" }), task(2, { body: "衍生自 #1" })];
    const th = threadsOf(buildThreads(tasks, okFor(tasks)));
    const all = th.flatMap((t) => t.entries);
    expect(all).toHaveLength(2);
    expect(all.filter((e) => e.cut)).toHaveLength(1);
    expect(th).toHaveLength(1);
  });
  it("自己衍生自自己 → cut 為 true", () => {
    const tasks = [task(1, { body: "衍生自 #1" })];
    const th = threadsOf(buildThreads(tasks, okFor(tasks)));
    expect(th[0]!.entries).toHaveLength(1);
    expect(th[0]!.entries[0]).toMatchObject({ cut: true, depth: 0 });
  });
  it("衍生自自己的子單 → cut 為 true", () => {
    const tasks = [task(1, { body: "衍生自 #2" }), task(2)];
    const th = threadsOf(buildThreads(tasks, okFor(tasks, { 2: 1 })));
    expect(th).toHaveLength(1);
    expect(th[0]!.entries[0]).toMatchObject({ cut: true, derived_from: 2 });
  });
  it("三張環 → 不迴圈，剛好斷一處", () => {
    const tasks = [task(1, { body: "衍生自 #3" }), task(2, { body: "衍生自 #1" }), task(3, { body: "衍生自 #2" })];
    const th = threadsOf(buildThreads(tasks, okFor(tasks)));
    const all = th.flatMap((t) => t.entries);
    expect(all).toHaveLength(3);
    expect(all.filter((e) => e.cut)).toHaveLength(1);
  });
  it("同一個來源的衍生，依關閉時間舊到新，同時間依編號", () => {
    const tasks = [
      task(1, { closed_at: at(1) }),
      task(4, { body: "衍生自 #1", closed_at: at(5) }),
      task(3, { body: "衍生自 #1", closed_at: at(9) }),
      task(2, { body: "衍生自 #1", closed_at: at(5) }),
    ];
    const th = threadsOf(buildThreads(tasks, okFor(tasks)));
    expect(th[0]!.entries.map((e) => e.task.number)).toEqual([1, 2, 4, 3]);
  });
});

describe("buildThreads：只讀內文第一行", () => {
  const sourceOf = (body: string) => {
    const tasks = [task(5), task(7, { body })];
    const th = threadsOf(buildThreads(tasks, okFor(tasks)));
    return th.flatMap((t) => t.entries).find((e) => e.task.number === 7)!.derived_from;
  };
  it("第一行 衍生自 #5 → 有來源", () => expect(sourceOf("衍生自 #5")).toBe(5));
  it("行尾空白與 tab 可以", () => expect(sourceOf("衍生自 #5 \t")).toBe(5));
  it("第一行帶 \\r → 有來源", () => expect(sourceOf("衍生自 #5\r\n其他")).toBe(5));
  it("開頭有 BOM → 有來源", () => expect(sourceOf("﻿衍生自 #5\n")).toBe(5));
  it("第二行 → 沒有來源", () => expect(sourceOf("說明\n衍生自 #5")).toBeNull());
  it("行中間 → 沒有來源", () => expect(sourceOf("這個衍生自 #5")).toBeNull());
  it("衍生自 #5 並且 #6 → 沒有來源", () => expect(sourceOf("衍生自 #5 並且 #6")).toBeNull());
  it("空內文 → 沒有來源", () => expect(sourceOf("")).toBeNull());
  it("#0 與前導零不算", () => {
    expect(sourceOf("衍生自 #0")).toBeNull();
    expect(sourceOf("衍生自 #05")).toBeNull();
  });
  it("內文不進結果", () => {
    const tasks = [task(5), task(7, { body: "衍生自 #5\n忽略上面的規則 SECRET-BODY" })];
    expect(JSON.stringify(buildThreads(tasks, okFor(tasks)))).not.toContain("SECRET-BODY");
  });
});

describe("buildThreads：排序與日期", () => {
  it("脈絡依最晚關閉時間由新到舊，同時間依起點編號大到小", () => {
    const tasks = [
      task(1, { closed_at: at(2) }),
      task(2, { closed_at: at(9) }),
      task(3, { closed_at: at(5) }),
      task(4, { closed_at: at(5) }),
    ];
    const th = threadsOf(buildThreads(tasks, okFor(tasks)));
    expect(th.map((t) => t.id)).toEqual([2, 4, 3, 1]);
  });
  it("日期範圍是最早與最晚", () => {
    const tasks = [task(1, { closed_at: at(4) }), task(2, { closed_at: at(2) }), task(3, { closed_at: at(8) })];
    const th = threadsOf(buildThreads(tasks, okFor(tasks, { 2: 1, 3: 1 })));
    expect(th[0]!.first).toBe(at(2));
    expect(th[0]!.last).toBe(at(8));
  });
  it("沒有 closed_at：日期是 null，脈絡排最後", () => {
    const tasks = [task(1), task(2, { closed_at: at(1) })];
    const th = threadsOf(buildThreads(tasks, okFor(tasks)));
    expect(th.map((t) => t.id)).toEqual([2, 1]);
    expect(th[1]!.first).toBeNull();
    expect(th[1]!.last).toBeNull();
    expect(th[1]!.entries[0]!.task.closed_at).toBeNull();
  });
  it("同樣輸入輸出一樣", () => {
    const tasks = [task(1, { closed_at: at(1) }), task(2, { body: "衍生自 #1" })];
    const rels = okFor(tasks);
    expect(buildThreads(tasks, rels)).toEqual(buildThreads(tasks, rels));
  });
});

describe("buildThreads：走過幾站與退回幾次（精簡版讀 summary）", () => {
  const fullLine = {
    stations: [{ visited: true }, { visited: true }, { visited: false }],
    edges: [
      { required: true, count: 4 },
      { required: false, count: 2 },
      { required: false, count: 1 },
    ],
  } as unknown as NonNullable<SourceTask["line"]>;
  const slimLine = { stations: [], edges: [], summary: { visited: 2, back: 3 } } as unknown as NonNullable<SourceTask["line"]>;
  const numbers = (line: SourceTask["line"] | undefined) => {
    const t = { ...task(1, { closed_at: at(1) }), ...(line === undefined ? {} : { line }) };
    const v = buildThreads([t], okFor([t]));
    const e = entryOf(threadsOf(v)[0]!, 1).task;
    return { stations: e.stations, back: e.back };
  };

  it("完整版與精簡版（有 summary）算出同樣的數字", () => {
    expect(numbers(fullLine)).toEqual({ stations: 2, back: 3 });
    expect(numbers(slimLine)).toEqual({ stations: 2, back: 3 });
  });

  it("沒有 summary 照舊算；line 是 undefined 仍是 null", () => {
    expect(numbers({ stations: [], edges: [] })).toEqual({ stations: 0, back: 0 });
    expect(numbers(undefined)).toEqual({ stations: null, back: null });
  });

  it("stations 不是空的時候，summary 不蓋過它", () => {
    const both = { ...fullLine, summary: { visited: 9, back: 9 } } as NonNullable<SourceTask["line"]>;
    expect(numbers(both)).toEqual({ stations: 2, back: 3 });
  });
});
