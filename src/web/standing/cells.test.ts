import { describe, expect, it } from "vitest";
import type { Box, Task, TaskState } from "../../shared/model.ts";
import { tasksInBox } from "../map/PipelineMap.tsx";
import { computeCells } from "./cells.ts";

const NOW = "2026-01-10T12:00:00Z";
const ago = (minutes: number): string => new Date(Date.parse(NOW) - minutes * 60_000).toISOString();

interface Extra {
  labels?: string[];
  pulls?: number;
  unknown?: string[];
  level?: "normal" | "notice" | "important" | "major" | null;
  closed?: boolean;
}

function task(number: number, box: Box, state: TaskState, since: string | null, extra: Extra = {}): Task {
  return {
    number,
    title: `任務 ${number}`,
    body: "",
    state: extra.closed ? "closed" : "open",
    status_labels: extra.labels ?? [],
    kind_labels: [],
    line: { waiting: [], unknown_labels: extra.unknown ?? [] },
    label_events: [],
    place: extra.closed ? null : { box, state, since },
    pulls: Array.from({ length: extra.pulls ?? 0 }, (_, i) => ({ number: 900 + i })),
    severity: { level: extra.level ?? null, labels: [], conflict: false },
  } as unknown as Task;
}

const NONE = new Map<number, string | null>();
function cell(tasks: Task[], key: string, containers = NONE) {
  const c = computeCells(tasks, NOW, containers).find((x) => x.key === key);
  if (!c) throw new Error(`沒有 ${key}`);
  return c;
}
const text = (c: { sub: { text: string }[] }): string => c.sub.map((p) => p.text).join(" ");

describe("computeCells 通則", () => {
  it("五格順序固定，0 筆時標題照寫、副標是沒有且不可點", () => {
    const cells = computeCells([], NOW, NONE);
    expect(cells.map((c) => c.key)).toEqual(["waiting", "major", "running", "queued", "anomaly"]);
    expect(cells.map((c) => c.title)).toEqual([
      "待決定 0 筆",
      "重大 0 筆",
      "進行中 0 筆",
      "待派工 0 筆",
      "異常 0 筆",
    ]);
    for (const c of cells) expect(c.sub).toEqual([{ text: "沒有", href: null }]);
  });
});

describe("待決定", () => {
  it("取等最久的一筆，href 是決定頁", () => {
    const c = cell([task(5, "入口", "waiting", ago(30)), task(6, "入口", "waiting", ago(120))], "waiting");
    expect(c.title).toBe("待決定 2 筆");
    expect(c.sub).toEqual([{ text: "最久已等 2 小時", href: "#/decide/6" }]);
  });
  it("等待時間相同取編號小的", () => {
    const c = cell([task(9, "入口", "waiting", ago(60)), task(4, "入口", "waiting", ago(60))], "waiting");
    expect(c.sub[0]?.href).toBe("#/decide/4");
  });
  it("全部沒有時間或讀不懂時是沒有等待時間", () => {
    const c = cell([task(1, "入口", "waiting", null), task(2, "入口", "waiting", "亂寫")], "waiting");
    expect(c.sub).toEqual([{ text: "沒有等待時間", href: null }]);
  });
  it("讀不懂的時間不參與", () => {
    const c = cell([task(1, "入口", "waiting", "亂寫"), task(2, "入口", "waiting", ago(10))], "waiting");
    expect(c.sub).toEqual([{ text: "最久已等 10 分鐘", href: "#/decide/2" }]);
  });
});

describe("進行中", () => {
  it("有容器開始時間：用那一句", () => {
    const c = cell([task(3, "實作", "running", ago(500))], "running", new Map([[3, ago(47)]]));
    expect(c.sub).toEqual([{ text: "最久已執行 47 分鐘（從容器開始算）", href: "#/task/3" }]);
  });
  it("沒有容器：用貼標籤那一句", () => {
    const c = cell([task(3, "實作", "running", ago(47))], "running", new Map([[3, null]]));
    expect(c.sub).toEqual([{ text: "最久已在這站 47 分鐘（從貼標籤算，讀不到容器）", href: "#/task/3" }]);
  });
  it("混合來源取時間最長那一筆的那一句", () => {
    const tasks = [task(1, "實作", "running", ago(300)), task(2, "實作", "running", ago(10))];
    const a = cell(tasks, "running", new Map([[2, ago(20)]]));
    expect(a.sub[0]).toEqual({ text: "最久已在這站 5 小時（從貼標籤算，讀不到容器）", href: "#/task/1" });
    const b = cell(tasks, "running", new Map([[1, ago(30)], [2, ago(90)]]));
    expect(b.sub[0]).toEqual({ text: "最久已執行 1 小時（從容器開始算）", href: "#/task/2" });
  });
  it("時間相同取編號小的", () => {
    const tasks = [task(8, "實作", "running", ago(20)), task(7, "實作", "running", ago(20))];
    expect(cell(tasks, "running").sub[0]?.href).toBe("#/task/7");
  });
  it("全部取不到是沒有時間；容器時間讀不懂改用貼標籤", () => {
    const none = cell([task(1, "實作", "running", null)], "running", new Map([[1, "亂寫"]]));
    expect(none.sub).toEqual([{ text: "沒有時間", href: null }]);
    const fallback = cell([task(1, "實作", "running", ago(5))], "running", new Map([[1, "亂寫"]]));
    expect(text(fallback)).toContain("從貼標籤算");
  });
  it("一天以上寫天與小時", () => {
    const c = cell([task(1, "實作", "running", ago(26 * 60))], "running");
    expect(text(c)).toContain("1 天 2 小時");
  });
});

describe("待派工", () => {
  it("取等最久的一筆，href 是任務頁", () => {
    const c = cell([task(1, "實作", "queued", ago(15)), task(2, "實作", "queued", ago(45))], "queued");
    expect(c.title).toBe("待派工 2 筆");
    expect(c.sub).toEqual([{ text: "最久已等 45 分鐘", href: "#/task/2" }]);
  });
  it("全部沒有時間", () => {
    expect(cell([task(1, "實作", "queued", null)], "queued").sub).toEqual([{ text: "沒有等待時間", href: null }]);
  });
});

describe("重大", () => {
  it("副標是 k 筆待決定且不可點；沒標等級與已關掉的不算", () => {
    const tasks = [
      task(1, "入口", "waiting", ago(5), { level: "major" }),
      task(2, "實作", "running", ago(5), { level: "major" }),
      task(3, "入口", "waiting", ago(5), { level: "important" }),
      task(4, "入口", "waiting", ago(5), { level: null }),
      task(5, "入口", "waiting", null, { level: "major", closed: true }),
    ];
    const c = cell(tasks, "major");
    expect(c.title).toBe("重大 2 筆");
    expect(c.sub).toEqual([{ text: "1 筆待決定", href: null }]);
  });
});

describe("異常", () => {
  const anomalies = (): Task[] => [
    task(10, "異常", "waiting", ago(5), { labels: ["a", "b"], level: "notice" }),
    task(11, "異常", "waiting", ago(5), { pulls: 2, level: "major" }),
    task(12, "異常", "waiting", ago(5), { labels: ["a", "b"], pulls: 3 }),
    task(13, "異常", "waiting", ago(5), { unknown: ["fac-x"], level: "normal" }),
    task(14, "異常", "waiting", ago(5), { labels: ["a", "b"], level: "notice" }),
    task(15, "實作", "running", ago(5), { labels: ["a", "b"] }),
  ];
  it("標題筆數等於異常框的長度，一筆多原因標題只算一次", () => {
    const tasks = anomalies();
    const c = cell(tasks, "anomaly");
    expect(c.title).toBe(`異常 ${tasksInBox(tasks, "異常").length} 筆`);
    expect(c.title).toBe("異常 5 筆");
  });
  it("每個原因各算一次，依序多標、多PR、表外", () => {
    const c = cell(anomalies(), "anomaly");
    expect(c.sub.map((p) => p.text)).toEqual(["多標 3 筆", "多PR 2 筆", "表外 1 筆"]);
  });
  it("href 是原因裡等級最高那一筆，同級取編號小，沒標等級最後", () => {
    const c = cell(anomalies(), "anomaly");
    // 多標：10(notice)、12(無)、14(notice) → 10
    // 多PR：11(major)、12(無) → 11
    expect(c.sub.map((p) => p.href)).toEqual(["#/task/10", "#/task/11", "#/task/13"]);
  });
  it("沒標等級排最後：只剩無等級與有等級時取有等級", () => {
    const tasks = [
      task(1, "異常", "waiting", null, { labels: ["a", "b"] }),
      task(2, "異常", "waiting", null, { labels: ["a", "b"], level: "normal" }),
    ];
    expect(cell(tasks, "anomaly").sub[0]?.href).toBe("#/task/2");
  });
  it("異常框裡沒有任何原因成立的任務算表外，每一筆都落在至少一個原因", () => {
    const tasks = [task(1, "異常", "waiting", null), task(2, "異常", "waiting", null, { pulls: 2 })];
    const c = cell(tasks, "anomaly");
    expect(c.sub.map((p) => p.text)).toEqual(["多PR 1 筆", "表外 1 筆"]);
    expect(c.sub[1]?.href).toBe("#/task/1");
  });
  it("沒有異常任務是沒有；不在異常框的不算", () => {
    const c = cell([task(15, "實作", "running", ago(5), { labels: ["a", "b"] })], "anomaly");
    expect(c.title).toBe("異常 0 筆");
    expect(c.sub).toEqual([{ text: "沒有", href: null }]);
  });
  it("已關掉的不算", () => {
    const c = cell([task(1, "異常", "waiting", null, { labels: ["a", "b"], closed: true })], "anomaly");
    expect(c.title).toBe("異常 0 筆");
  });
});
