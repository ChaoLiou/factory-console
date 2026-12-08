import { describe, expect, it } from "vitest";
import { arrivals, pendingGates, type PendingGate } from "./gate-notify.ts";
import type { Task } from "./model.ts";

function task(number: number, labels: string[], opts: { state?: "open" | "closed"; title?: string } = {}): Task {
  return {
    number,
    title: opts.title ?? `任務 ${number}`,
    state: opts.state ?? "open",
    status_labels: labels,
  } as Task;
}

describe("pendingGates", () => {
  it("fac-needs-spec 落在規格關卡", () => {
    expect(pendingGates([task(1, ["fac-needs-spec"])])).toEqual([
      { number: 1, title: "任務 1", gate: "規格關卡", key: "1:規格關卡" },
    ]);
  });

  it("fac-in-pr 加審查標籤落在審查關卡（clean 與 flagged 都算）", () => {
    const out = pendingGates([task(2, ["fac-in-pr", "fac-review-clean"]), task(3, ["fac-in-pr", "fac-review-flagged"])]);
    expect(out.map((p) => [p.number, p.gate])).toEqual([
      [2, "審查關卡"],
      [3, "審查關卡"],
    ]);
  });

  it("fac-in-pr 沒有審查標籤不算", () => {
    expect(pendingGates([task(4, ["fac-in-pr"])])).toEqual([]);
  });

  it("只有審查標籤、沒有 fac-in-pr 不算", () => {
    expect(pendingGates([task(4, ["fac-review-clean"])])).toEqual([]);
  });

  it("fac-evidence 落在驗證關卡", () => {
    expect(pendingGates([task(5, ["fac-evidence"])])[0].gate).toBe("驗證關卡");
  });

  it("fac-needs-info 落在待補充", () => {
    expect(pendingGates([task(6, ["fac-needs-info"])])[0].gate).toBe("待補充");
  });

  it("fac-needs-decision 落在待裁決", () => {
    expect(pendingGates([task(7, ["fac-needs-decision"])])[0].gate).toBe("待裁決");
  });

  it("其他標籤不算", () => {
    expect(pendingGates([task(8, ["fac-ready"]), task(9, ["fac-triage"]), task(10, [])])).toEqual([]);
  });

  it("關著的任務不算", () => {
    expect(pendingGates([task(11, ["fac-needs-decision"], { state: "closed" })])).toEqual([]);
  });

  it("空陣列回 []", () => {
    expect(pendingGates([])).toEqual([]);
  });

  it("標題空字串照回", () => {
    expect(pendingGates([task(12, ["fac-evidence"], { title: "" })])[0].title).toBe("");
  });

  it("輸出照任務編號由小到大", () => {
    const out = pendingGates([task(30, ["fac-evidence"]), task(5, ["fac-needs-info"]), task(12, ["fac-needs-spec"])]);
    expect(out.map((p) => p.number)).toEqual([5, 12, 30]);
  });

  it("同時落在兩格就回兩筆，key 不同，順序照表由上到下", () => {
    const out = pendingGates([task(1, ["fac-needs-decision", "fac-needs-spec"])]);
    expect(out.map((p) => p.gate)).toEqual(["規格關卡", "待裁決"]);
    expect(new Set(out.map((p) => p.key)).size).toBe(2);
  });

  it("不改傳入的陣列順序", () => {
    const input = [task(3, ["fac-evidence"]), task(1, ["fac-evidence"])];
    pendingGates(input);
    expect(input.map((t) => t.number)).toEqual([3, 1]);
  });
});

const pg = (number: number, gate: PendingGate["gate"] = "待裁決"): PendingGate => ({
  number,
  title: `t${number}`,
  gate,
  key: `${number}:${gate}`,
});

describe("arrivals", () => {
  const pending = [pg(1), pg(2), pg(3)];

  it("已知集合是空的：全部是新到", () => {
    expect(arrivals(pending, new Set())).toEqual(pending);
  });

  it("已知集合是滿的：沒有新到", () => {
    expect(arrivals(pending, new Set(pending.map((p) => p.key)))).toEqual([]);
  });

  it("一部分：只回不在集合裡的，順序不變", () => {
    expect(arrivals(pending, new Set(["2:待裁決"])).map((p) => p.number)).toEqual([1, 3]);
  });

  it("呼叫前後已知集合的內容相同", () => {
    const known = new Set(["2:待裁決"]);
    arrivals(pending, known);
    expect([...known]).toEqual(["2:待裁決"]);
  });

  it("同一個編號換了關卡是新的 key，會回", () => {
    expect(arrivals([pg(1, "驗證關卡")], new Set(["1:待裁決"]))).toHaveLength(1);
  });

  it("同一個 key 在已知集合裡就不再回", () => {
    expect(arrivals([pg(1)], new Set(["1:待裁決"]))).toEqual([]);
  });
});
