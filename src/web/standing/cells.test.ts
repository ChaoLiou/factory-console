import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Box, Relations, StandingRuns, Station, Task, TaskState } from "../../shared/model.ts";
import { HIGH_FACTOR } from "../../shared/trace-rules.ts";
import type { RelationsInput } from "../../shared/waiting-on.ts";
import { classifyQueued } from "../map/classify.ts";
import { tasksInBox } from "../map/PipelineMap.tsx";
import { computeCards, computeCells, shortSpan } from "./cells.ts";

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

const MIN = 60_000;
const at = (ms: number): string => new Date(Date.parse(NOW) - ms).toISOString();
function runsOf(
  list: { task: number; station?: Station; ms: number }[],
  typical: StandingRuns["typical"] = {},
): StandingRuns {
  return { ok: true, runs: list.map((r) => ({ task: r.task, station: r.station ?? "實作", started_at: at(r.ms) })), typical };
}
const NONE: StandingRuns = { ok: true, runs: [], typical: {} };
function cell(tasks: Task[], key: string, runs: StandingRuns | null = NONE) {
  const c = computeCells(tasks, NOW, runs).find((x) => x.key === key);
  if (!c) throw new Error(`沒有 ${key}`);
  return c;
}
const text = (c: { sub: { text: string }[] }): string => c.sub.map((p) => p.text).join(" ");

describe("computeCells 通則", () => {
  it("五格順序固定，0 筆時標題照寫、副標沒有任何字", () => {
    const cells = computeCells([], NOW, NONE);
    expect(cells.map((c) => c.key)).toEqual(["waiting", "major", "running", "queued", "anomaly"]);
    expect(cells.map((c) => c.title)).toEqual([
      "待決定 0 筆",
      "重大 0 筆",
      "進行中 0 筆",
      "待派工 0 筆",
      "異常 0 筆",
    ]);
    for (const c of cells) expect(c.sub).toEqual([]);
  });
  it("原始碼找不到已執行、多標、表外、跑中，也沒有 FROM_CONTAINER", () => {
    const src = readFileSync(join(import.meta.dirname, "cells.ts"), "utf8");
    for (const w of ["已執行", "多標", "表外", "跑中", "FROM_CONTAINER", "FROM_LABEL"]) expect(src, w).not.toContain(w);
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
  it("有 log：寫「最久已進行 n（站內）」，連到任務頁", () => {
    const c = cell([task(3, "實作", "running", ago(500))], "running", runsOf([{ task: 3, ms: 47 * MIN }]));
    expect(c.sub).toEqual([{ text: "最久已進行 47 分鐘（站內）", href: "#/task/3" }]);
  });
  it("標題筆數含沒有 log 的；副標只在有 log 的裡取最久", () => {
    const tasks = [
      task(1, "實作", "running", ago(900)), // 沒有 log，標籤貼得最早
      task(2, "實作", "running", ago(900)),
      task(3, "實作", "running", ago(900)),
    ];
    const c = cell(tasks, "running", runsOf([{ task: 2, ms: 10 * MIN }, { task: 3, ms: 30 * MIN }]));
    expect(c.title).toBe("進行中 3 筆");
    expect(c.sub).toEqual([{ text: "最久已進行 30 分鐘（站內）", href: "#/task/3" }]);
  });
  it("全都沒有 log：sub 為空，筆數照算", () => {
    const c = cell([task(1, "實作", "running", ago(5)), task(2, "實作", "running", ago(5))], "running");
    expect(c.title).toBe("進行中 2 筆");
    expect(c.sub).toEqual([]);
  });
  it("時間相同取編號小的", () => {
    const tasks = [task(8, "實作", "running", ago(900)), task(7, "實作", "running", ago(900))];
    const c = cell(tasks, "running", runsOf([{ task: 8, ms: 20 * MIN }, { task: 7, ms: 20 * MIN }]));
    expect(c.sub[0]?.href).toBe("#/task/7");
  });
  it("log 開始時間早於 place.since 的是上一輪，不進候選；剛好等於 since 算", () => {
    const since = ago(60);
    const tasks = [task(1, "實作", "running", since), task(2, "實作", "running", since)];
    const c = cell(tasks, "running", runsOf([{ task: 1, ms: 61 * MIN }, { task: 2, ms: 60 * MIN }]));
    expect(c.sub[0]?.href).toBe("#/task/2");
    expect(cell([tasks[0]!], "running", runsOf([{ task: 1, ms: 61 * MIN }])).sub).toEqual([]);
  });
  it("place.since 是 null 時不能比，當成沒有 log", () => {
    const c = cell([task(1, "實作", "running", null)], "running", runsOf([{ task: 1, ms: 5 * MIN }]));
    expect(c.sub).toEqual([]);
  });
  it("只認目前這一站的 log", () => {
    const c = cell([task(1, "實作", "running", ago(900))], "running", runsOf([{ task: 1, station: "審查", ms: 5 * MIN }]));
    expect(c.sub).toEqual([]);
  });
  it("runs 是 null 或 ok:false：sub 為空，筆數照算", () => {
    const tasks = [task(1, "實作", "running", ago(900))];
    for (const r of [null, { ok: false, runs: [], typical: {} } as StandingRuns]) {
      const c = cell(tasks, "running", r);
      expect(c.title).toBe("進行中 1 筆");
      expect(c.sub).toEqual([]);
    }
  });
  it("一天以上寫天與小時", () => {
    const c = cell([task(1, "實作", "running", ago(30 * 60))], "running", runsOf([{ task: 1, ms: 26 * 60 * MIN }]));
    expect(text(c)).toContain("1 天 2 小時");
  });
  describe("比這一站平常久的警示", () => {
    const typical = 10 * MIN;
    const tasks = (): Task[] => [task(5, "實作", "running", ago(900))];
    it("剛好等於 typical × HIGH_FACTOR 是警示，連到任務頁", () => {
      const c = cell(tasks(), "running", runsOf([{ task: 5, ms: typical * HIGH_FACTOR }], { 實作: typical }));
      expect(c.sub).toEqual([{ text: "⚠ #5 已進行 20 分鐘（站內，平常 10 分鐘）", href: "#/task/5" }]);
    });
    it("少一毫秒不是警示", () => {
      const c = cell(tasks(), "running", runsOf([{ task: 5, ms: typical * HIGH_FACTOR - 1 }], { 實作: typical }));
      expect(c.sub).toEqual([{ text: "最久已進行 19 分鐘（站內）", href: "#/task/5" }]);
    });
    it("那一站沒有 typical 時不警示", () => {
      const c = cell(tasks(), "running", runsOf([{ task: 5, ms: 9999 * MIN }], { 審查: typical }));
      expect(text(c)).not.toContain("⚠");
    });
    it("警示只對最久那一筆：另一站更超過自己平常但不是最久，不警示", () => {
      const ts = [task(1, "實作", "running", ago(9000)), task(2, "審查", "running", ago(9000))];
      const r = runsOf(
        [{ task: 1, station: "實作", ms: 50 * MIN }, { task: 2, station: "審查", ms: 30 * MIN }],
        { 實作: 40 * MIN, 審查: 5 * MIN },
      );
      const c = cell(ts, "running", r);
      expect(c.sub).toEqual([{ text: "最久已進行 50 分鐘（站內）", href: "#/task/1" }]);
    });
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
  it("0 筆時 sub 為空", () => {
    expect(cell([], "queued").sub).toEqual([]);
  });
});

describe("異常框的任務算待決定（status-fix #502）", () => {
  const tasks = [
    task(1, "異常", "waiting", null),
    task(2, "入口", "waiting", ago(30)),
    task(3, "實作", "running", ago(5)),
    task(4, "實作", "queued", ago(10)),
  ];
  it("待決定筆數含異常框，進行中與待派工不含", () => {
    expect(cell(tasks, "waiting").title).toBe("待決定 2 筆");
    expect(cell(tasks, "running").title).toBe("進行中 1 筆");
    expect(cell(tasks, "queued").title).toBe("待派工 1 筆");
  });
  it("異常那一格仍算它", () => {
    expect(cell(tasks, "anomaly").title).toBe("異常 1 筆");
  });
  it("待決定副標：異常沒有等待時間，不參與最久", () => {
    expect(cell(tasks, "waiting").sub).toEqual([{ text: "最久已等 30 分鐘", href: "#/decide/2" }]);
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
  it("每個原因各算一次，依序多狀態、多PR、例外", () => {
    const c = cell(anomalies(), "anomaly");
    expect(c.sub.map((p) => p.text)).toEqual(["多狀態 3 筆", "多PR 2 筆", "例外 1 筆"]);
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
  it("異常框裡沒有任何原因成立的任務算例外，每一筆都落在至少一個原因", () => {
    const tasks = [task(1, "異常", "waiting", null), task(2, "異常", "waiting", null, { pulls: 2 })];
    const c = cell(tasks, "anomaly");
    expect(c.sub.map((p) => p.text)).toEqual(["多PR 1 筆", "例外 1 筆"]);
    expect(c.sub[1]?.href).toBe("#/task/1");
  });
  it("沒有異常任務時 sub 為空；不在異常框的不算", () => {
    const c = cell([task(15, "實作", "running", ago(5), { labels: ["a", "b"] })], "anomaly");
    expect(c.title).toBe("異常 0 筆");
    expect(c.sub).toEqual([]);
  });
  it("已關掉的不算", () => {
    const c = cell([task(1, "異常", "waiting", null, { labels: ["a", "b"], closed: true })], "anomaly");
    expect(c.title).toBe("異常 0 筆");
  });
});

describe("待派工不含在等（blocked-by-who 4.1）", () => {
  function queued(number: number, minutesAgo: number | null, station = true): Task {
    const t = task(number, "實作", "queued", minutesAgo === null ? null : ago(minutesAgo));
    (t.place as { blocker_station: boolean }).blocker_station = station;
    return t;
  }
  const rel = (blocked_by: number[]): Relations => ({
    status: "ok",
    parent: null,
    children: [],
    blocked_by,
    blocked_by_unlisted: [],
    blocks: [],
    mentioned_by: [],
  });
  const loaded = (relations: Record<number, Relations>): RelationsInput => ({ phase: "loaded", status: "ok", relations });
  const queuedCell = (tasks: Task[], relations: RelationsInput) => {
    const c = computeCells(tasks, NOW, NONE, relations).find((x) => x.key === "queued");
    if (!c) throw new Error("沒有 queued");
    return c;
  };

  it("在等的不算：5 筆排隊、2 筆在等，待派工 3 筆", () => {
    const tasks = [queued(1, 10), queued(2, 20), queued(3, 30), queued(4, 90), queued(5, 80), task(8, "實作", "running", ago(1))];
    const rels = loaded({ 1: rel([]), 2: rel([]), 3: rel([]), 4: rel([8]), 5: rel([8]) });
    expect(queuedCell(tasks, rels).title).toBe("待派工 3 筆");
  });
  it("副標只在待派工的任務裡取等最久：在等的那一筆更久也不取", () => {
    const tasks = [queued(1, 10), queued(2, 20), queued(4, 600)];
    const c = queuedCell(tasks, loaded({ 1: rel([]), 2: rel([]), 4: rel([8]) }));
    expect(c.sub).toEqual([{ text: "最久已等 20 分鐘", href: "#/task/2" }]);
  });
  it("沒有待派工、有在等：0 筆，副標留空", () => {
    const c = queuedCell([queued(4, 600)], loaded({ 4: rel([8]) }));
    expect(c.title).toBe("待派工 0 筆");
    expect(c.sub).toEqual([]);
  });
  it("關係還沒讀：要等的站不算待派工，也不算在等；站不因擋住者而停的照算", () => {
    const tasks = [queued(1, 10), queued(2, 20, false)];
    expect(queuedCell(tasks, { phase: "loading" }).title).toBe("待派工 1 筆");
  });
  it("讀不到與沒有憑證：不知道在不在等的不算待派工", () => {
    const tasks = [queued(1, 10), queued(2, 20)];
    expect(queuedCell(tasks, { phase: "failed", reason: "x" }).title).toBe("待派工 0 筆");
    expect(queuedCell(tasks, { phase: "loaded", status: "no-credential", relations: {} }).title).toBe("待派工 0 筆");
  });
  it("沒給關係時與還沒讀相同", () => {
    expect(computeCells([queued(1, 10)], NOW, NONE).find((x) => x.key === "queued")?.title).toBe("待派工 0 筆");
  });
  it("跟產線圖是同一份分類：待派工等於 classifyQueued 的 free 筆數", () => {
    const tasks = [queued(1, 10), queued(2, 20), queued(4, 600), queued(5, 5, false)];
    const rels = loaded({ 1: rel([]), 2: rel([]), 4: rel([2]), 5: rel([2]) });
    const free = [...classifyQueued(tasks, rels).values()].filter((v) => v.kind === "free").length;
    expect(queuedCell(tasks, rels).title).toBe(`待派工 ${free} 筆`);
  });
});

describe("shortSpan", () => {
  it("邊界：只寫一個單位，無條件捨去，負數當 0", () => {
    expect(shortSpan(59_000)).toBe("0分");
    expect(shortSpan(60_000)).toBe("1分");
    expect(shortSpan(59 * MIN + 59_000)).toBe("59分");
    expect(shortSpan(60 * MIN)).toBe("1時");
    expect(shortSpan(23 * 60 * MIN + 59 * MIN)).toBe("23時");
    expect(shortSpan(24 * 60 * MIN)).toBe("1天");
    expect(shortSpan(-5 * MIN)).toBe("0分");
  });
});

describe("computeCards", () => {
  const card = (tasks: Task[], key: string, runs: StandingRuns | null = NONE) => {
    const c = computeCards(tasks, NOW, runs).find((x) => x.key === key);
    if (!c) throw new Error(`沒有 ${key}`);
    return c;
  };
  const nums = (c: { items: { number: number }[] }): number[] => c.items.map((i) => i.number);

  it("五張卡順序固定、標籤照寫、0 筆 items 為空、failed 只有進行中可能是 true", () => {
    const cards = computeCards([], NOW, null);
    expect(cards.map((c) => c.key)).toEqual(["waiting", "major", "running", "queued", "anomaly"]);
    expect(cards.map((c) => c.label)).toEqual(["待決定", "重大", "進行中", "待派工", "異常"]);
    for (const c of cards) {
      expect(c.count).toBe(0);
      expect(c.items).toEqual([]);
    }
    expect(cards.map((c) => c.failed)).toEqual([false, false, true, false, false]);
  });

  it("count 與 computeCells 的筆數相同", () => {
    const tasks = [
      task(1, "入口", "waiting", ago(5), { level: "major" }),
      task(2, "實作", "running", ago(50)),
      task(3, "實作", "queued", ago(5)),
      task(4, "異常", "waiting", null, { labels: ["a", "b"] }),
    ];
    const runs = runsOf([{ task: 2, ms: 10 * MIN }]);
    const cells = computeCells(tasks, NOW, runs);
    const cards = computeCards(tasks, NOW, runs);
    for (const c of cards) expect(c.count).toBe(Number(/(\d+) 筆/.exec(cells.find((x) => x.key === c.key)!.title)![1]));
  });

  it("待決定與待派工：等得久的在前、沒有時間的在後、相同編號小的在前；膠囊是 shortSpan", () => {
    const w = card(
      [
        task(1, "入口", "waiting", null),
        task(9, "入口", "waiting", ago(60)),
        task(4, "入口", "waiting", ago(60)),
        task(7, "入口", "waiting", ago(120)),
        task(2, "入口", "waiting", "亂寫"),
      ],
      "waiting",
    );
    expect(nums(w)).toEqual([7, 4, 9, 1, 2]);
    expect(w.items.map((i) => i.pill)).toEqual(["2時", "1時", "1時", "", ""]);
    const q = card([task(3, "實作", "queued", ago(5)), task(2, "實作", "queued", ago(45)), task(1, "實作", "queued", null)], "queued");
    expect(nums(q)).toEqual([2, 3, 1]);
  });

  it("href：待決定是決定頁，其他是任務頁", () => {
    const tasks = [
      task(1, "入口", "waiting", ago(5), { level: "major" }),
      task(2, "實作", "running", ago(60)),
      task(3, "實作", "queued", ago(5)),
      task(4, "異常", "waiting", null, { labels: ["a", "b"] }),
    ];
    const runs = runsOf([{ task: 2, ms: 5 * MIN }]);
    const cards = computeCards(tasks, NOW, runs);
    const hrefs = (k: string): string[] => cards.find((c) => c.key === k)!.items.map((i) => i.href);
    expect(hrefs("waiting")).toEqual(["#/decide/1", "#/decide/4"]);
    expect(hrefs("major")).toEqual(["#/task/1"]);
    expect(hrefs("running")).toEqual(["#/task/2"]);
    expect(hrefs("queued")).toEqual(["#/task/3"]);
    expect(hrefs("anomaly")).toEqual(["#/task/4"]);
  });

  it("重大：待決定在前，膠囊是框名或「決定」，place 為 null 寫「—」，已關掉的不收", () => {
    const tasks = [
      task(1, "實作", "running", ago(5), { level: "major" }),
      task(2, "入口", "waiting", ago(5), { level: "major" }),
      task(3, "入口", "waiting", null, { level: "major", closed: true }),
      { ...task(4, "入口", "waiting", null, { level: "major" }), place: null } as Task,
    ];
    const c = card(tasks, "major");
    expect(c.count).toBe(3);
    expect(nums(c)).toEqual([2, 1, 4]);
    expect(c.items.map((i) => i.pill)).toEqual(["決定", "實作", "—"]);
  });

  describe("進行中", () => {
    const typical = 10 * MIN;
    const one = (ms: number, tp: StandingRuns["typical"]) =>
      card([task(5, "實作", "running", ago(900))], "running", runsOf([{ task: 5, ms }], tp));
    it("只收有開始時間的，站內時間長的在前；count 照算；failed 為 false", () => {
      const tasks = [
        task(1, "實作", "running", ago(900)),
        task(2, "實作", "running", ago(900)),
        task(3, "實作", "running", ago(900)),
      ];
      const c = card(tasks, "running", runsOf([{ task: 2, ms: 10 * MIN }, { task: 3, ms: 30 * MIN }]));
      expect(c.count).toBe(3);
      expect(nums(c)).toEqual([3, 2]);
      expect(c.items.map((i) => i.pill)).toEqual(["30分", "10分"]);
      expect(c.failed).toBe(false);
    });
    it("剛好等於 typical × HIGH_FACTOR 是警示，少一毫秒不是", () => {
      expect(one(typical * HIGH_FACTOR, { 實作: typical }).items[0]).toMatchObject({ pill: "⚠ 20分", alert: true });
      expect(one(typical * HIGH_FACTOR - 1, { 實作: typical }).items[0]).toMatchObject({ pill: "19分", alert: false });
    });
    it("該站沒有 typical 不警示", () => {
      expect(one(800 * MIN, { 審查: typical }).items[0]?.alert).toBe(false);
    });
    it("開始時間早於 place.since 的不收", () => {
      const since = ago(60);
      const c = card([task(1, "實作", "running", since)], "running", runsOf([{ task: 1, ms: 61 * MIN }]));
      expect(c.items).toEqual([]);
      expect(c.count).toBe(1);
    });
    it("runs 為 null 或 ok:false：items 空、count 照算、failed 為 true", () => {
      for (const r of [null, { ok: false, runs: [], typical: {} } as StandingRuns]) {
        const c = card([task(1, "實作", "running", ago(900))], "running", r);
        expect(c).toMatchObject({ count: 1, items: [], failed: true });
      }
    });
    it("有 count 但沒有任何開始時間：failed 為 false", () => {
      const c = card([task(1, "實作", "running", ago(5))], "running");
      expect(c).toMatchObject({ count: 1, items: [], failed: false });
    });
  });

  it("異常：重大在前，其次編號小；膠囊依序是多狀態、多PR、例外", () => {
    const tasks = [
      task(10, "異常", "waiting", null, { labels: ["a", "b"] }),
      task(11, "異常", "waiting", null, { pulls: 2, level: "major" }),
      task(12, "異常", "waiting", null, { labels: ["a", "b"], pulls: 2 }),
      task(13, "異常", "waiting", null, { unknown: ["fac-x"] }),
      task(14, "異常", "waiting", null),
    ];
    const c = card(tasks, "anomaly");
    expect(nums(c)).toEqual([11, 10, 12, 13, 14]);
    expect(c.items.map((i) => i.pill)).toEqual(["多PR", "多狀態", "多狀態、多PR", "例外", "例外"]);
  });

  it("標題空字串是 null，有字就照給", () => {
    const empty = { ...task(1, "入口", "waiting", ago(5)), title: "" } as Task;
    expect(card([empty], "waiting").items[0]?.title).toBeNull();
    expect(card([task(2, "入口", "waiting", ago(5))], "waiting").items[0]?.title).toBe("任務 2");
  });

  it("原始碼的字串只在 cells.ts 出現「多狀態」「多PR」「例外」", () => {
    const src = readFileSync(join(import.meta.dirname, "cells.ts"), "utf8");
    for (const w of ["多狀態", "多PR", "例外"]) expect(src, w).toContain(w);
    for (const f of ["StatusRow.tsx", "StatusCard.tsx"]) {
      let other = "";
      try {
        other = readFileSync(join(import.meta.dirname, f), "utf8");
      } catch {
        continue;
      }
      for (const w of ["多狀態", "多PR", "例外"]) expect(other, `${f} ${w}`).not.toContain(w);
    }
  });
});
