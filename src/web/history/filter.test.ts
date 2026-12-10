import { afterEach, describe, expect, it, vi } from "vitest";
import type { Relations } from "../../shared/model.ts";
import { filterThreads } from "./filter.ts";
import { buildThreads, type SourceTask, type Thread } from "./threads.ts";

const task = (number: number, title: string, o: { body?: string; kind?: string[] } = {}): SourceTask => ({
  number,
  title,
  body: o.body ?? "",
  state: "closed",
  kind_labels: o.kind ?? [],
  severity: { level: null, labels: [], conflict: false },
  closed_at: `2026-03-${String(number).padStart(2, "0")}T00:00:00Z`,
});

function build(tasks: SourceTask[], parents: Record<number, number> = {}): Thread[] {
  const relations: Record<number, Relations> = Object.fromEntries(
    tasks.map((t) => [
      t.number,
      { status: "ok", parent: parents[t.number] ?? null, children: [], blocked_by: [], blocked_by_unlisted: [], blocks: [], mentioned_by: [] },
    ]),
  );
  const v = buildThreads(tasks, { phase: "loaded", status: "ok", relations });
  if (v.kind !== "threads") throw new Error("不是 threads");
  return v.threads;
}
const numbers = (ths: Thread[]) => ths.flatMap((t) => t.entries.flatMap((e) => [e.task.number, ...e.children.map((c) => c.number)]));

afterEach(() => vi.unstubAllGlobals());

describe("filterThreads：搜尋", () => {
  const tasks = [task(10, "登入頁改版"), task(21, "Search Box"), task(33, "其他")];
  const threads = build(tasks);

  it("標題命中", () => {
    const out = filterThreads(threads, "登入", null);
    expect(numbers(out)).toEqual([10]);
    expect(out[0]!.entries[0]!.task.matched).toBe(true);
  });
  it("不分大小寫", () => {
    expect(numbers(filterThreads(threads, "search BOX", null))).toEqual([21]);
  });
  it("編號命中", () => {
    expect(numbers(filterThreads(threads, "33", null))).toEqual([33]);
  });
  it("編號命中含開頭的 #", () => {
    expect(numbers(filterThreads(threads, "#21", null))).toEqual([21]);
  });
  it("前後空白去掉", () => {
    expect(numbers(filterThreads(threads, "  登入  ", null))).toEqual([10]);
  });
  it("沒有命中 → 空陣列", () => {
    expect(filterThreads(threads, "不存在的字", null)).toEqual([]);
  });
});

describe("filterThreads：保留", () => {
  it("命中的子單 → 它的主單在結果裡且 matched 為 false，沒命中的兄弟不在", () => {
    const tasks = [task(1, "主單"), task(2, "目標子單"), task(3, "別的子單")];
    const out = filterThreads(build(tasks, { 2: 1, 3: 1 }), "目標", null);
    expect(out).toHaveLength(1);
    const e = out[0]!.entries[0]!;
    expect(e.task.number).toBe(1);
    expect(e.task.matched).toBe(false);
    expect(e.children.map((c) => [c.number, c.matched])).toEqual([[2, true]]);
  });
  it("命中衍生的主單 → 衍生祖先一路到起點都在，matched 為 false", () => {
    const tasks = [
      task(1, "起點"),
      task(2, "中間", { body: "衍生自 #1" }),
      task(3, "末端目標", { body: "衍生自 #2" }),
      task(4, "旁支", { body: "衍生自 #1" }),
    ];
    const out = filterThreads(build(tasks), "末端", null);
    expect(out).toHaveLength(1);
    expect(out[0]!.entries.map((e) => [e.task.number, e.task.matched])).toEqual([
      [1, false],
      [2, false],
      [3, true],
    ]);
  });
  it("命中衍生主單的子單 → 該主單與祖先都在", () => {
    const tasks = [task(1, "起點"), task(2, "下一張", { body: "衍生自 #1" }), task(3, "子單目標")];
    const out = filterThreads(build(tasks, { 3: 2 }), "子單目標", null);
    expect(out[0]!.entries.map((e) => e.task.number)).toEqual([1, 2]);
  });
  it("脈絡的統計與日期範圍不受篩選影響", () => {
    const tasks = [task(1, "主單"), task(2, "目標"), task(3, "別的")];
    const full = build(tasks, { 2: 1, 3: 1 });
    const out = filterThreads(full, "目標", null);
    expect(out[0]!.children_count).toBe(full[0]!.children_count);
    expect(out[0]!.first).toBe(full[0]!.first);
    expect(out[0]!.last).toBe(full[0]!.last);
  });
});

describe("filterThreads：類型", () => {
  const kinds = ["fac-kind-bug", "fac-kind-feature", "fac-kind-copy", "fac-kind-chore"];
  const tasks = kinds.map((k, i) => task(i + 1, `任務 ${i + 1}`, { kind: [k] }));
  const threads = build(tasks);
  for (const [i, k] of kinds.entries()) {
    it(`${k} 只剩那一筆`, () => {
      expect(numbers(filterThreads(threads, "", k))).toEqual([i + 1]);
    });
  }
  it("類型與搜尋兩個條件都要成立才算命中", () => {
    expect(filterThreads(threads, "任務 1", "fac-kind-feature")).toEqual([]);
  });
  it("類型命中的子單 → 保留主單，主單 matched 為 false", () => {
    const ts = [task(1, "主單", { kind: ["fac-kind-chore"] }), task(2, "子單", { kind: ["fac-kind-bug"] })];
    const out = filterThreads(build(ts, { 2: 1 }), "", "fac-kind-bug");
    expect(out[0]!.entries[0]!.task).toMatchObject({ number: 1, matched: false });
    expect(out[0]!.entries[0]!.children).toMatchObject([{ number: 2, matched: true }]);
  });
});

describe("filterThreads：清掉與不重新讀", () => {
  const threads = build([task(1, "甲"), task(2, "乙")]);
  it("query 空且 kind 為 null → 回傳同一個 threads", () => {
    expect(filterThreads(threads, "", null)).toBe(threads);
    expect(filterThreads(threads, "   ", null)).toBe(threads);
  });
  it("fetch 換成會丟例外的，照樣跑完", () => {
    const boom = vi.fn(() => {
      throw new Error("不該呼叫 fetch");
    });
    vi.stubGlobal("fetch", boom);
    expect(numbers(filterThreads(threads, "甲", "fac-kind-bug"))).toEqual([]);
    expect(numbers(filterThreads(threads, "甲", null))).toEqual([1]);
    expect(boom).not.toHaveBeenCalled();
  });
});
