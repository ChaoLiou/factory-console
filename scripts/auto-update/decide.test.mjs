import { describe, expect, it } from "vitest";
import { decide } from "./decide.mjs";

const base = {
  main: "bbb",
  running: "aaa",
  lastSeen: "",
  lastFailed: "",
  changed: ["src/app.ts"],
};

const rules = [
  {
    name: "up-to-date：main 等於 running",
    input: { ...base, main: "aaa" },
    expected: { action: "skip", reason: "up-to-date" },
  },
  {
    name: "already-failed：main 等於 lastFailed",
    input: { ...base, lastFailed: "bbb" },
    expected: { action: "skip", reason: "already-failed" },
  },
  {
    name: "already-seen：main 等於 lastSeen",
    input: { ...base, lastSeen: "bbb" },
    expected: { action: "skip", reason: "already-seen" },
  },
  {
    name: "docs-only：只動 specs/ 與 docs/",
    input: { ...base, changed: ["specs/x/design.md", "docs/tech-spec.md"] },
    expected: { action: "record", reason: "docs-only" },
  },
  {
    name: "code-changed：有別的檔案",
    input: { ...base, changed: ["src/app.ts"] },
    expected: { action: "update", reason: "code-changed", installDeps: false },
  },
];

const edges = [
  {
    name: "specs-old/x 不算在 specs/ 底下",
    input: { ...base, changed: ["specs-old/x"] },
    expected: { action: "update", reason: "code-changed", installDeps: false },
  },
  {
    name: "docs.md 不算在 docs/ 底下",
    input: { ...base, changed: ["docs.md"] },
    expected: { action: "update", reason: "code-changed", installDeps: false },
  },
  {
    name: "docs 加 lockfile 同改：update，installDeps 為真",
    input: { ...base, changed: ["docs/a.md", "package-lock.json"] },
    expected: { action: "update", reason: "code-changed", installDeps: true },
  },
  {
    name: "只改 package.json：update，installDeps 為假",
    input: { ...base, changed: ["package.json"] },
    expected: { action: "update", reason: "code-changed", installDeps: false },
  },
  {
    name: "changed 是空的：record，docs-only",
    input: { ...base, changed: [] },
    expected: { action: "record", reason: "docs-only" },
  },
];

describe("decide 五條規則", () => {
  for (const c of rules) {
    it(c.name, () => {
      expect(decide(c.input)).toMatchObject(c.expected);
    });
  }
});

describe("decide 邊界", () => {
  for (const c of edges) {
    it(c.name, () => {
      expect(decide(c.input)).toMatchObject(c.expected);
    });
  }
});

describe("decide 順序", () => {
  it("up-to-date 先於 already-failed 與 already-seen", () => {
    const r = decide({ ...base, main: "aaa", lastFailed: "aaa", lastSeen: "aaa" });
    expect(r.reason).toBe("up-to-date");
  });

  it("already-failed 先於 already-seen", () => {
    const r = decide({ ...base, lastFailed: "bbb", lastSeen: "bbb" });
    expect(r.reason).toBe("already-failed");
  });

  it("already-seen 先於 docs-only", () => {
    const r = decide({ ...base, lastSeen: "bbb", changed: ["docs/a.md"] });
    expect(r.reason).toBe("already-seen");
  });

  it("lastFailed 之後 main 前進了，照常判", () => {
    const r = decide({ ...base, main: "ccc", lastFailed: "bbb" });
    expect(r.action).toBe("update");
  });

  it("lastSeen 與 lastFailed 為空字串或 undefined 時不誤判相等", () => {
    expect(decide({ ...base, lastSeen: undefined, lastFailed: undefined }).action).toBe("update");
  });
});

const MIN = 5 * 60 * 1000;

const intervalCases = [
  {
    name: "4 分 59 秒：wait，min-interval",
    input: { ...base, sinceLastSwapMs: MIN - 1000 },
    expected: { action: "wait", reason: "min-interval", installDeps: false },
  },
  {
    name: "0 毫秒：wait",
    input: { ...base, sinceLastSwapMs: 0 },
    expected: { action: "wait", reason: "min-interval" },
  },
  {
    name: "剛好 5 分鐘：update",
    input: { ...base, sinceLastSwapMs: MIN },
    expected: { action: "update", reason: "code-changed" },
  },
  {
    name: "超過 5 分鐘：update",
    input: { ...base, sinceLastSwapMs: MIN + 1 },
    expected: { action: "update", reason: "code-changed" },
  },
  {
    name: "null：update",
    input: { ...base, sinceLastSwapMs: null },
    expected: { action: "update", reason: "code-changed" },
  },
  {
    name: "沒給：update",
    input: { ...base },
    expected: { action: "update", reason: "code-changed" },
  },
  {
    name: "間隔內 docs-only：record",
    input: { ...base, changed: ["docs/a.md"], sinceLastSwapMs: 1000 },
    expected: { action: "record", reason: "docs-only" },
  },
  {
    name: "間隔內 up-to-date：skip",
    input: { ...base, main: "aaa", sinceLastSwapMs: 1000 },
    expected: { action: "skip", reason: "up-to-date" },
  },
  {
    name: "間隔內 already-failed：skip",
    input: { ...base, lastFailed: "bbb", sinceLastSwapMs: 1000 },
    expected: { action: "skip", reason: "already-failed" },
  },
  {
    name: "間隔內 already-seen：skip",
    input: { ...base, lastSeen: "bbb", sinceLastSwapMs: 1000 },
    expected: { action: "skip", reason: "already-seen" },
  },
  {
    name: "間隔內動了 lockfile：wait，installDeps 為假",
    input: { ...base, changed: ["package-lock.json"], sinceLastSwapMs: 1000 },
    expected: { action: "wait", reason: "min-interval", installDeps: false },
  },
];

describe("decide 換版間隔", () => {
  for (const c of intervalCases) {
    it(c.name, () => {
      expect(decide(c.input)).toMatchObject(c.expected);
    });
  }
});

describe("decide 不改輸入", () => {
  it("changed 不被改動", () => {
    const changed = ["b", "a"];
    decide({ ...base, changed });
    expect(changed).toEqual(["b", "a"]);
  });
});
