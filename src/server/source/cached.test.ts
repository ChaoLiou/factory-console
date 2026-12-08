import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TREE_TTL_MS, createCachedSource } from "./cached.ts";
import type { IssueRef, PullInfo, PullMemo, ReadSource, SpecFile } from "./types.ts";

const task = (number: number, state: "open" | "closed"): IssueRef => ({
  number,
  title: `t${number}`,
  body: "",
  state,
  labels: [],
  created_at: "2026-01-01T00:00:00Z",
});

const pull = (number: number, state: PullInfo["state"], updated_at: string): PullInfo => ({
  number,
  title: "",
  body: "",
  branch: "b",
  state,
  head_sha: "s",
  ci: "none",
  reviews: [],
  comments: [],
  updated_at,
});

// 假的 ReadSource：數每個方法被呼叫幾次。
function fake(opts: { tasks?: () => IssueRef[]; pulls?: () => PullInfo[]; specs?: SpecFile[] } = {}) {
  const calls: Record<string, number> = {};
  const hit = (k: string) => (calls[k] = (calls[k] ?? 0) + 1);
  const fail = { value: undefined as Error | undefined };
  const inner: ReadSource = {
    async listTasks() {
      hit("listTasks");
      return opts.tasks ? opts.tasks() : [];
    },
    async getRelations() {
      hit("getRelations");
      if (fail.value) throw fail.value;
      return { sub_issues: [], blocked_by: [], mentioned_by: [] };
    },
    async getTimeline(n) {
      hit("getTimeline");
      if (fail.value) throw fail.value;
      return [{ type: "closed", at: `t${n}-${calls.getTimeline}`, actor: "u" }];
    },
    async listPulls() {
      hit("listPulls");
      return opts.pulls ? opts.pulls() : [];
    },
    async listPullsLight(memo: PullMemo) {
      hit("listPullsLight");
      const list = opts.pulls ? opts.pulls() : [];
      return Promise.all(
        list.map((p) =>
          memo.pull(p.number, p.updated_at, p.state, async () => {
            hit(`pullDetail${p.number}`);
            if (fail.value) throw fail.value;
            return p;
          }),
        ),
      );
    },
    async getPull() {
      return undefined;
    },
    async getDiff() {
      return undefined;
    },
    async listSpecFiles() {
      return opts.specs ?? [];
    },
    async listSpecFilesLight(known) {
      hit("tree");
      return (opts.specs ?? []).map((f) => {
        const content = known.get(f.sha);
        if (content === undefined) hit(`blob-${f.sha}`);
        return { ...f, content: content ?? f.content };
      });
    },
    async listEvidence() {
      return [];
    },
    async readEvidence() {
      return undefined;
    },
  };
  return { inner, calls, fail };
}

describe("cached：關掉的任務", () => {
  it("(a) 清單回 closed，第二次 getTimeline 與 getRelations 不再呼叫 inner", async () => {
    const f = fake({ tasks: () => [task(1, "closed")] });
    const c = createCachedSource(f.inner, () => 0);
    await c.listTasks();
    await c.getTimeline(1);
    await c.getRelations(1);
    await c.getTimeline(1);
    await c.getRelations(1);
    expect(f.calls.getTimeline).toBe(1);
    expect(f.calls.getRelations).toBe(1);
  });

  it("(b) listTasks、listPulls 清單、open 任務的 getTimeline 第二次仍呼叫 inner", async () => {
    const f = fake({ tasks: () => [task(1, "open")], pulls: () => [pull(5, "open", "u1")] });
    const c = createCachedSource(f.inner, () => 0);
    await c.listTasks();
    await c.listTasks();
    await c.listPulls();
    await c.listPulls();
    await c.getTimeline(1);
    await c.getTimeline(1);
    await c.getRelations(1);
    await c.getRelations(1);
    expect(f.calls.listTasks).toBe(2);
    expect(f.calls.listPullsLight).toBe(2);
    expect(f.calls.pullDetail5).toBe(2);
    expect(f.calls.getTimeline).toBe(2);
    expect(f.calls.getRelations).toBe(2);
  });

  it("清單裡沒有的任務，讀線上且不存", async () => {
    const f = fake({ tasks: () => [] });
    const c = createCachedSource(f.inner, () => 0);
    await c.listTasks();
    await c.getTimeline(9);
    await c.getTimeline(9);
    expect(f.calls.getTimeline).toBe(2);
  });

  it("(c) 先 closed 再 open，第二次 getTimeline 呼叫 inner", async () => {
    let state: "open" | "closed" = "closed";
    const f = fake({ tasks: () => [task(1, state)] });
    const c = createCachedSource(f.inner, () => 0);
    await c.listTasks();
    await c.getTimeline(1);
    await c.getTimeline(1);
    expect(f.calls.getTimeline).toBe(1);
    state = "open";
    await c.listTasks();
    await c.getTimeline(1);
    expect(f.calls.getTimeline).toBe(2);
  });

  it("(k) 沒有任何任務時 listTasks 回空陣列且不快取", async () => {
    const f = fake({ tasks: () => [] });
    const c = createCachedSource(f.inner, () => 0);
    expect(await c.listTasks()).toEqual([]);
    expect(await c.listTasks()).toEqual([]);
    expect(f.calls.listTasks).toBe(2);
  });
});

describe("cached：PR 細節", () => {
  it("(d) closed PR 在 updated_at 沒變時不再讀，變了就重讀；open 每次都讀", async () => {
    let updated = "u1";
    const f = fake({ pulls: () => [pull(7, "merged", updated), pull(8, "open", "x")] });
    const c = createCachedSource(f.inner, () => 0);
    await c.listPulls();
    await c.listPulls();
    expect(f.calls.pullDetail7).toBe(1);
    expect(f.calls.pullDetail8).toBe(2);
    updated = "u2";
    await c.listPulls();
    expect(f.calls.pullDetail7).toBe(2);
  });
});

describe("cached：規格", () => {
  const specs: SpecFile[] = [{ path: "specs/a/x.md", content: "hello", sha: "sha1" }];

  it("(e) 同一個 sha 的內容只讀一次", async () => {
    const f = fake({ specs });
    let t = 0;
    const c = createCachedSource(f.inner, () => t);
    await c.listSpecFiles();
    t = TREE_TTL_MS + 1; // 目錄樹過期，重列，但內容由 sha 決定
    const again = await c.listSpecFiles();
    expect(f.calls.tree).toBe(2);
    expect(f.calls["blob-sha1"]).toBe(1);
    expect(again[0]?.content).toBe("hello");
  });

  it("(f) 目錄樹在 TREE_TTL_MS 內不再讀，過了再讀", async () => {
    const f = fake({ specs });
    let t = 1000;
    const c = createCachedSource(f.inner, () => t);
    await c.listSpecFiles();
    t += TREE_TTL_MS - 1;
    await c.listSpecFiles();
    expect(f.calls.tree).toBe(1);
    t += 1;
    await c.listSpecFiles();
    expect(f.calls.tree).toBe(2);
  });
});

describe("cached：失敗與 refresh", () => {
  it("(g) inner 第一次丟錯、第二次成功，第二次真的呼叫 inner", async () => {
    const f = fake({ tasks: () => [task(1, "closed")] });
    const c = createCachedSource(f.inner, () => 0);
    await c.listTasks();
    f.fail.value = new Error("boom");
    await expect(c.getTimeline(1)).rejects.toThrow("boom");
    f.fail.value = undefined;
    await c.getTimeline(1);
    expect(f.calls.getTimeline).toBe(2);
    await c.getTimeline(1);
    expect(f.calls.getTimeline).toBe(2);
  });

  it("(h) refreshTask 只讓那一筆的下一次讀呼叫 inner", async () => {
    const f = fake({ tasks: () => [task(1, "closed"), task(2, "closed")] });
    const c = createCachedSource(f.inner, () => 0);
    await c.listTasks();
    await c.getTimeline(1);
    await c.getTimeline(2);
    c.refreshTask(1, []);
    expect(f.calls.getTimeline).toBe(2); // 只標記，不讀
    await c.getTimeline(1);
    await c.getTimeline(2);
    expect(f.calls.getTimeline).toBe(3);
    await c.getTimeline(1); // 讀成功後又命中
    expect(f.calls.getTimeline).toBe(3);
  });

  it("refreshTask 也讓指定 PR 的細節重讀，別的 PR 不受影響", async () => {
    const f = fake({ pulls: () => [pull(7, "merged", "u"), pull(8, "merged", "u")] });
    const c = createCachedSource(f.inner, () => 0);
    await c.listPulls();
    c.refreshTask(1, [7]);
    await c.listPulls();
    expect(f.calls.pullDetail7).toBe(2);
    expect(f.calls.pullDetail8).toBe(1);
  });

  it("(i) refreshTask 之後 inner 丟錯：原樣丟出，舊的留著，下一次讀還是會再試", async () => {
    const f = fake({ tasks: () => [task(1, "closed")] });
    const c = createCachedSource(f.inner, () => 100);
    await c.listTasks();
    const before = await c.getTimeline(1);
    c.refreshTask(1, []);
    f.fail.value = new Error("boom");
    await expect(c.getTimeline(1)).rejects.toThrow("boom");
    await expect(c.getTimeline(1)).rejects.toThrow("boom");
    expect(f.calls.getTimeline).toBe(3); // 失敗後標記還在，每次都再試
    f.fail.value = undefined;
    const after = await c.getTimeline(1);
    expect(after).not.toEqual(before); // 成功才換掉
    expect(f.calls.getTimeline).toBe(4);
  });

  it("(j) 命中時 cachedAt 回當初讀的時間，沒命中回 undefined", async () => {
    const f = fake({ tasks: () => [task(1, "closed")] });
    let t = Date.parse("2026-03-01T00:00:00Z");
    const c = createCachedSource(f.inner, () => t);
    await c.listTasks();
    expect(c.cachedAt(1)).toBeUndefined();
    await c.getTimeline(1);
    expect(c.cachedAt(1)).toBeUndefined();
    t += 60_000;
    await c.getTimeline(1);
    expect(c.cachedAt(1)).toBe("2026-03-01T00:00:00.000Z");
    c.refreshTask(1, []);
    await c.getTimeline(1);
    expect(c.cachedAt(1)).toBeUndefined();
  });
});

describe("cached：只在記憶體", () => {
  it("(k) 原始碼沒有 fs 的匯入", () => {
    const src = readFileSync(new URL("./cached.ts", import.meta.url), "utf8");
    expect(src).not.toMatch(/from\s+["'](node:)?fs(\/promises)?["']/);
    expect(src).not.toMatch(/require\(\s*["'](node:)?fs/);
  });
});
