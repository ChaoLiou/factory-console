import { describe, expect, it } from "vitest";
import type { Box, Task, TaskState } from "../../shared/model.ts";
import { sortInBox, waitingTasks } from "../map/PipelineMap.tsx";
import { decisionQueue, navCount, neighbours, oldestWaiting } from "./queue.ts";

function task(number: number, box: Box, state: TaskState, since: string | null, level: string | null = null, closed = false): Task {
  return {
    number,
    title: `任務 ${number}`,
    body: "",
    state: closed ? "closed" : "open",
    status_labels: [],
    kind_labels: [],
    line: { waiting: [] },
    label_events: [],
    place: closed ? null : { box, state, since },
    pulls: [],
    severity: { level, labels: [], conflict: false },
  } as unknown as Task;
}

const sample: Task[] = [
  task(1, "審查關卡", "waiting", "2026-01-10T09:00:00Z"),
  task(2, "規格關卡", "waiting", "2026-01-09T09:00:00Z"),
  task(3, "驗證關卡", "waiting", null, "critical"),
  task(4, "實作", "running", "2026-01-10T11:00:00Z"),
  task(6, "異常", "waiting", "2026-01-10T10:00:00Z"),
  task(7, "審查關卡", "waiting", "2026-01-01T00:00:00Z", null, true),
];

describe("decisionQueue", () => {
  it("順序與 waitingTasks 加 sortInBox 完全相同，回新陣列", () => {
    const q = decisionQueue(sample);
    expect(q.map((t) => t.number)).toEqual(waitingTasks(sample).sort(sortInBox).map((t) => t.number));
    expect(q).not.toBe(sample);
  });
  it("只含開著而且等廠主的任務", () => {
    const nums = decisionQueue(sample).map((t) => t.number);
    expect(nums).not.toContain(4);
    expect(nums).not.toContain(7);
    expect(nums).toHaveLength(4);
  });
  it("不改動輸入", () => {
    const copy = [...sample];
    decisionQueue(sample);
    expect(sample).toEqual(copy);
  });
});

describe("decisionQueue 與異常框的任務（status-fix #502）", () => {
  const list: Task[] = [
    task(10, "異常", "waiting", null),
    task(11, "審查關卡", "waiting", "2026-01-10T09:00:00Z"),
    task(12, "異常", "waiting", null, "major"),
    task(13, "審查關卡", "waiting", "2026-01-11T09:00:00Z"),
  ];
  it("異常框的任務在待決定裡，沒有等待時間的排在同級有等待時間的之後，最後才比編號", () => {
    expect(decisionQueue(list).map((t) => t.number)).toEqual([12, 11, 13, 10]);
  });
  it("上一筆、下一筆走得到異常任務", () => {
    const q = decisionQueue(list);
    expect(neighbours(q, 10)).toMatchObject({ index: 3, prev: q[2], next: null });
    expect(neighbours(q, 13).next?.number).toBe(10);
  });
});

describe("neighbours", () => {
  const q = decisionQueue(sample);
  it("第一筆沒有上一筆", () => {
    const n = neighbours(q, q[0]!.number);
    expect(n).toMatchObject({ index: 0, total: q.length, prev: null });
    expect(n.next).toBe(q[1]);
  });
  it("最後一筆沒有下一筆", () => {
    const n = neighbours(q, q[q.length - 1]!.number);
    expect(n).toMatchObject({ index: q.length - 1, next: null });
    expect(n.prev).toBe(q[q.length - 2]);
  });
  it("中間那一筆兩邊都有", () => {
    const n = neighbours(q, q[1]!.number);
    expect(n.prev).toBe(q[0]);
    expect(n.next).toBe(q[2]);
  });
  it("只有一筆：兩個都是 null，total 是 1", () => {
    const one = [q[0]!];
    expect(neighbours(one, one[0]!.number)).toEqual({ index: 0, total: 1, prev: null, next: null });
  });
  it("編號不在清單：index、prev、next 都是 null", () => {
    expect(neighbours(q, 999)).toEqual({ index: null, total: q.length, prev: null, next: null });
  });
});

describe("oldestWaiting", () => {
  it("回等最久的那一筆（waitingTasks 的第一筆）", () => {
    expect(oldestWaiting(sample)?.number).toBe(waitingTasks(sample)[0]?.number);
    expect(oldestWaiting(sample)?.number).toBe(2);
  });
  it("沒有任務等廠主時回 null", () => {
    expect(oldestWaiting([task(4, "實作", "running", null)])).toBeNull();
    expect(oldestWaiting([])).toBeNull();
  });
});

describe("navCount", () => {
  it("0 回 null、1 回 1、99 回 99、100 回 99+", () => {
    expect(navCount(0)).toBeNull();
    expect(navCount(1)).toBe("1");
    expect(navCount(99)).toBe("99");
    expect(navCount(100)).toBe("99+");
  });
});
