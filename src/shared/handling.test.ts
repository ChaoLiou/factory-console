import { describe, expect, it } from "vitest";
import { compareWaiting, countByHandling, handlingOf, NO_HANDLING_CTX, taskHandling, type HandlingCtx } from "./handling.ts";
import type { GateSettings, Task, WaitingItem } from "./model.ts";

const settings = {
  status: "ok",
  gates: [],
  presets: [{ id: "p", name: "全停", label: "fac-gate-p", gates: { design: "stop", requirements: "stop" } }],
  cells: { requirements: "stop", design: "auto", tasks: "unreadable", review: "stop", verify: "auto" },
  reviewed_label: "fac-gate-reviewed",
} as unknown as GateSettings;

interface Over {
  number?: number;
  labels?: string[];
  gate_labels?: string[] | undefined;
  box?: string;
  level?: "major" | "important" | "notice" | "normal" | null;
  since?: string | null;
  items?: WaitingItem[];
}
function task(o: Over = {}): Task {
  return {
    number: o.number ?? 1,
    title: "t",
    state: "open",
    status_labels: o.labels ?? [],
    gate_labels: "gate_labels" in o ? o.gate_labels : [],
    place: { box: o.box ?? "規格關卡", state: "waiting", since: o.since === undefined ? "2026-01-01T00:00:00Z" : o.since },
    severity: { level: o.level ?? null, labels: [], conflict: false },
    line: { waiting: [], waiting_items: o.items ?? [] },
  } as unknown as Task;
}
const item = (cell?: WaitingItem["cell"], hold?: true): Pick<WaitingItem, "cell" | "hold"> => ({
  ...(cell ? { cell } : {}),
  ...(hold ? { hold } : {}),
});

describe("handlingOf：design 6.1 八條", () => {
  it("1 設定是 null 回 owner", () => {
    expect(handlingOf(task(), null, null, item("design"))).toBe("owner");
  });
  it("1 設定 status 不是 ok 回 owner", () => {
    expect(handlingOf(task(), { ...settings, status: "unreadable" }, null, item("design"))).toBe("owner");
  });
  it.each(["fac-needs-info", "fac-needs-decision", "fac-wont-do"])("2 帶 %s 回 owner", (l) => {
    expect(handlingOf(task({ labels: [l] }), settings, null, item("design"))).toBe("owner");
  });
  it("3 異常框回 owner", () => {
    expect(handlingOf(task({ box: "異常" }), settings, null, item("design"))).toBe("owner");
  });
  it("4 major 回 owner", () => {
    expect(handlingOf(task({ level: "major" }), settings, null, item("design"))).toBe("owner");
  });
  it("5 hold 回 owner", () => {
    expect(handlingOf(task(), settings, null, item("design", true))).toBe("owner");
  });
  it("6 沒有 cell 回 owner", () => {
    expect(handlingOf(task(), settings, null, item())).toBe("owner");
  });
  it("7 那一格是 auto 回 auto", () => {
    expect(handlingOf(task(), settings, null, item("design"))).toBe("auto");
    expect(handlingOf(task(), settings, null, item("verify"))).toBe("auto");
  });
  it("7 套餐標籤蓋過預設，主任務的也沿用", () => {
    expect(handlingOf(task({ gate_labels: ["fac-gate-p"] }), settings, null, item("design"))).toBe("owner");
    expect(handlingOf(task(), settings, { gate_labels: ["fac-gate-p"] }, item("design"))).toBe("owner");
  });
  it("8 stop 與 unreadable 回 owner", () => {
    expect(handlingOf(task(), settings, null, item("requirements"))).toBe("owner");
    expect(handlingOf(task(), settings, null, item("tasks"))).toBe("owner");
  });
  it("gate_labels 沒有欄位不丟錯", () => {
    expect(handlingOf(task({ gate_labels: undefined }), settings, null, item("design"))).toBe("auto");
  });
});

const ctx: HandlingCtx = { settings, parent: () => null };

describe("taskHandling：多條取最嚴", () => {
  it("兩條都 auto 才是 auto", () => {
    expect(taskHandling(task({ items: [{ kind: "spec-gate", text: "a", cell: "design" }, { kind: "other", text: "b", cell: "verify" }] }), ctx)).toBe("auto");
  });
  it("其中一條 owner 整筆 owner", () => {
    expect(taskHandling(task({ items: [{ kind: "spec-gate", text: "a", cell: "design" }, { kind: "other", text: "b", cell: "requirements" }] }), ctx)).toBe("owner");
  });
  it("沒有等待項目用 review 那一格", () => {
    expect(taskHandling(task(), ctx)).toBe("owner");
    expect(taskHandling(task(), { settings: { ...settings, cells: { ...settings.cells, review: "auto" } }, parent: () => null })).toBe("auto");
  });
});

const autoItems: WaitingItem[] = [{ kind: "spec-gate", text: "a", cell: "design" }];

describe("compareWaiting", () => {
  const sorted = (ts: Task[], c: HandlingCtx = ctx) => [...ts].sort(compareWaiting(c)).map((t) => t.number);
  it("要介入在代處理之前，即使代處理等級較高、等較久", () => {
    const a = task({ number: 1, items: autoItems, level: "important", since: "2025-01-01T00:00:00Z" });
    const o = task({ number: 2, items: [{ kind: "other", text: "x", cell: "requirements" }], level: "normal" });
    expect(sorted([a, o])).toEqual([2, 1]);
  });
  it("同種內等級高在前，再等最久在前", () => {
    const x = task({ number: 1, items: autoItems, level: "normal", since: "2025-01-01T00:00:00Z" });
    const y = task({ number: 2, items: autoItems, level: "important", since: "2026-01-01T00:00:00Z" });
    const z = task({ number: 3, items: autoItems, level: "normal", since: "2024-01-01T00:00:00Z" });
    expect(sorted([x, y, z])).toEqual([2, 3, 1]);
  });
  it("沒有 since 排同級最後；同樣就編號小的在前", () => {
    const a = task({ number: 5, items: autoItems, since: null });
    const b = task({ number: 4, items: autoItems, since: null });
    const c = task({ number: 9, items: autoItems });
    expect(sorted([a, b, c])).toEqual([9, 4, 5]);
  });
  it("只有代處理時照同一種裡面的規則", () => {
    expect(sorted([task({ number: 2, items: autoItems, level: "normal" }), task({ number: 1, items: autoItems, level: "important" })])).toEqual([1, 2]);
  });
  it("設定讀不到全部 owner，照等級與時間", () => {
    expect(sorted([task({ number: 2, items: autoItems }), task({ number: 1, items: autoItems, level: "important" })], NO_HANDLING_CTX)).toEqual([1, 2]);
  });
  it("0 筆與 128 筆", () => {
    expect(sorted([])).toEqual([]);
    const many = Array.from({ length: 128 }, (_, i) => task({ number: 128 - i, items: autoItems }));
    expect(sorted(many)).toEqual(Array.from({ length: 128 }, (_, i) => i + 1));
  });
});

describe("countByHandling", () => {
  it("兩種各幾筆", () => {
    expect(countByHandling([task({ number: 1, items: autoItems }), task({ number: 2 }), task({ number: 3, items: autoItems })], ctx)).toEqual({ owner: 1, auto: 2 });
    expect(countByHandling([], ctx)).toEqual({ owner: 0, auto: 0 });
  });
});
