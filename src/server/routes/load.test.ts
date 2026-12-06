import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { Console, LoadEvent, LoadKey, RelationsResponse, Task } from "../../shared/model.ts";
import { createApp } from "../app.ts";
import { loadDispatchTable } from "../line/table.ts";
import { createSeedSource } from "../source/seed.ts";
import type { IssueRef, PullInfo, RawRelations, ReadSource, SpecFile } from "../source/types.ts";

const ROOT = resolve(import.meta.dirname, "..", "..", "..");
const PORT = 4872;
const HOST = `127.0.0.1:${PORT}`;
const table = loadDispatchTable(ROOT);

const issue = (number: number): IssueRef => ({
  number,
  title: `任務 ${number}`,
  body: "",
  state: "open",
  labels: [],
  created_at: "2026-01-01T00:00:00Z",
});
const none: RawRelations = { sub_issues: [], blocked_by: [], mentioned_by: [] };
const pull = (number: number): PullInfo => ({
  number,
  title: `PR ${number}`,
  body: "",
  branch: `task/${number}`,
  state: "open",
  head_sha: "a".repeat(40),
  ci: "none",
  reviews: [],
  comments: [],
});
const spec = (path: string): SpecFile => ({ path, content: "x", sha: "s" });

interface Fake {
  tasks?: IssueRef[];
  pulls?: PullInfo[];
  specs?: SpecFile[];
  relations?: Record<number, RawRelations | Error>;
  listPulls?: ReadSource["listPulls"];
}

function fakeReader(f: Fake = {}): ReadSource {
  const base = createSeedSource(join(ROOT, "seed"));
  const tasks = f.tasks ?? [issue(1), issue(2)];
  const pulls = f.pulls ?? [pull(7), pull(8)];
  const specs = f.specs ?? [spec("specs/a/spec.json")];
  return {
    ...base,
    listTasks: async () => tasks,
    listPulls:
      f.listPulls ??
      (async (onProgress) => {
        onProgress?.(0, pulls.length);
        pulls.forEach((_, i) => onProgress?.(i + 1, pulls.length));
        return pulls;
      }),
    listSpecFiles: async (onProgress) => {
      onProgress?.(0, specs.length);
      specs.forEach((_, i) => onProgress?.(i + 1, specs.length));
      return specs;
    },
    getTimeline: async () => [],
    getRelations: async (n: number) => {
      const r = (f.relations ?? {})[n] ?? none;
      if (r instanceof Error) throw r;
      return r;
    },
  } as ReadSource;
}

function make(reader: ReadSource | undefined, withLine = true) {
  return createApp({
    port: PORT,
    repo: "a/b",
    source: "seed",
    hasCredential: () => false,
    webRoot: "/nonexistent",
    now: () => "2026-02-01T00:00:00Z",
    reader,
    ...(withLine
      ? { line: { table, account: "seed-owner", dispatchRecords: () => ({}), traces: () => ({ get: () => [] }) } }
      : {}),
  });
}

type App = ReturnType<typeof make>;
const call = (app: App, path: string, headers: Record<string, string> = { Host: HOST }) =>
  app.request(path, { headers });

async function events(app: App): Promise<LoadEvent[]> {
  const res = await call(app, "/api/load");
  const text = await res.text();
  return text
    .split("\n")
    .filter((l) => l !== "")
    .map((l) => JSON.parse(l) as LoadEvent);
}

const idx = (evs: LoadEvent[], type: string, key?: LoadKey) =>
  evs.findIndex((e) => e.type === type && (key === undefined || ("key" in e && e.key === key)));
const BLOCKING: LoadKey[] = ["console", "tasks", "pulls", "specs", "traces", "timeline"];

describe("GET /api/load：事件順序", () => {
  it("標頭是 ndjson 與 no-store", async () => {
    const res = await call(make(fakeReader()), "/api/load");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("application/x-ndjson");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("console 在最前，且 done 帶 repo；其他類的 done 不帶 repo", async () => {
    const evs = await events(make(fakeReader()));
    expect(evs[0]).toEqual({ type: "run", key: "console" });
    expect(evs[1]).toEqual({ type: "done", key: "console", total: null, repo: "a/b" });
    for (const e of evs) if (e.type === "done" && e.key !== "console") expect(e).not.toHaveProperty("repo");
  });

  it("tasks、pulls、specs、traces 在 console 完成後才 run", async () => {
    const evs = await events(make(fakeReader()));
    const consoleDone = idx(evs, "done", "console");
    for (const k of ["tasks", "pulls", "specs", "traces"] as LoadKey[]) {
      expect(idx(evs, "run", k)).toBeGreaterThan(consoleDone);
    }
  });

  it("timeline 與 relations 在 tasks 完成之後才 run", async () => {
    const evs = await events(make(fakeReader()));
    const tasksDone = idx(evs, "done", "tasks");
    expect(idx(evs, "run", "timeline")).toBeGreaterThan(tasksDone);
    expect(idx(evs, "run", "relations")).toBeGreaterThan(tasksDone);
  });

  it("ready 在擋住進入的六類 done 之後；relations 事件在 ready 之後且是最後一個", async () => {
    const evs = await events(make(fakeReader()));
    const ready = idx(evs, "ready");
    expect(ready).toBeGreaterThan(-1);
    for (const k of BLOCKING) expect(idx(evs, "done", k)).toBeLessThan(ready);
    expect(idx(evs, "done", "relations")).toBeGreaterThan(ready);
    expect(idx(evs, "relations")).toBeGreaterThan(idx(evs, "done", "relations"));
    expect(evs[evs.length - 1]?.type).toBe("relations");
  });

  it("done 帶筆數：tasks 是任務數，沒有筆數的 console 與 traces 是 null", async () => {
    const evs = await events(make(fakeReader({ tasks: [issue(1), issue(2), issue(3)] })));
    expect(evs).toContainEqual({ type: "done", key: "tasks", total: 3 });
    expect(evs).toContainEqual({ type: "done", key: "traces", total: null });
  });
});

describe("GET /api/load：筆數", () => {
  it("count 的總數與最後一次對得上，最後一次是 (total, total)", async () => {
    const evs = await events(make(fakeReader({ tasks: [issue(1), issue(2), issue(3)] })));
    for (const [key, total] of [["pulls", 2], ["specs", 1], ["timeline", 3], ["relations", 3]] as [LoadKey, number][]) {
      const counts = evs.filter((e) => e.type === "count" && e.key === key);
      expect(counts.length).toBeGreaterThan(0);
      expect(counts[counts.length - 1]).toEqual({ type: "count", key, done: total, total });
      expect(evs).toContainEqual({ type: "done", key, total });
    }
  });

  it("0 筆：只收到 (0, 0)，照樣有 done 與 ready", async () => {
    const evs = await events(make(fakeReader({ tasks: [], pulls: [], specs: [] })));
    for (const key of ["pulls", "specs", "timeline", "relations"] as LoadKey[]) {
      expect(evs.filter((e) => e.type === "count" && e.key === key)).toEqual([
        { type: "count", key, done: 0, total: 0 },
      ]);
    }
    expect(idx(evs, "ready")).toBeGreaterThan(-1);
  });
});

describe("GET /api/load：失敗", () => {
  it("擋住進入的一類讀到一半丟例外：fail 帶原文，沒有 ready，串流關掉", async () => {
    const reader = fakeReader({
      listPulls: async (onProgress) => {
        onProgress?.(0, 2);
        onProgress?.(1, 2);
        throw new Error("GitHub 說不行");
      },
    });
    const evs = await events(make(reader));
    expect(evs).toContainEqual({ type: "fail", key: "pulls", reason: "GitHub 說不行" });
    expect(idx(evs, "ready")).toBe(-1);
    expect(idx(evs, "relations")).toBe(-1);
    // fail 之後不再送事件
    expect(evs[evs.length - 1]).toEqual({ type: "fail", key: "pulls", reason: "GitHub 說不行" });
  });

  it("listTasks 丟例外：tasks 的 fail，沒有 timeline 與 relations", async () => {
    const reader = { ...fakeReader(), listTasks: async () => { throw new Error("列不出來"); } } as ReadSource;
    const evs = await events(make(reader));
    expect(evs).toContainEqual({ type: "fail", key: "tasks", reason: "列不出來" });
    expect(idx(evs, "run", "timeline")).toBe(-1);
    expect(idx(evs, "ready")).toBe(-1);
  });

  it("timeline 一筆丟例外：timeline 的 fail，沒有 ready", async () => {
    const reader = { ...fakeReader(), getTimeline: async () => { throw new Error("時間線壞了"); } } as ReadSource;
    const evs = await events(make(reader));
    expect(evs).toContainEqual({ type: "fail", key: "timeline", reason: "時間線壞了" });
    expect(idx(evs, "ready")).toBe(-1);
  });

  it("關係一筆失敗：照樣有 ready 與 relations，那一筆標 unreadable，沒有 fail", async () => {
    const evs = await events(make(fakeReader({ relations: { 2: new Error("關係壞了") } })));
    expect(evs.some((e) => e.type === "fail")).toBe(false);
    expect(idx(evs, "ready")).toBeGreaterThan(-1);
    const rel = evs.find((e) => e.type === "relations");
    expect(rel?.type === "relations" && rel.body.relations[2]).toMatchObject({ status: "unreadable", reason: "關係壞了" });
    expect(rel?.type === "relations" && rel.body.relations[1]?.status).toBe("ok");
  });

  it("沒有 reader：console 照常 done，tasks 送 fail「找不到讀取來源」，沒有 ready", async () => {
    const evs = await events(make(undefined));
    expect(evs).toContainEqual({ type: "done", key: "console", total: null, repo: "a/b" });
    expect(evs).toContainEqual({ type: "fail", key: "tasks", reason: "找不到讀取來源" });
    expect(idx(evs, "ready")).toBe(-1);
  });

  it("沒有 line：同樣是 tasks 的 fail", async () => {
    const evs = await events(make(fakeReader(), false));
    expect(evs).toContainEqual({ type: "fail", key: "tasks", reason: "找不到讀取來源" });
  });
});

describe("GET /api/load：內容跟既有三條路由一樣", () => {
  it("ready 的 info 與 tasks、relations 的 body 對得上 /api/console、/api/tasks、/api/relations", async () => {
    const reader = fakeReader({
      tasks: [issue(1), issue(2), issue(3)],
      relations: { 1: { ...none, sub_issues: [2] }, 2: { ...none, parent: 1, blocked_by: [3] }, 3: none },
    });
    const app = make(reader);
    const evs = await events(app);
    const ready = evs.find((e) => e.type === "ready");
    const rel = evs.find((e) => e.type === "relations");
    const info = (await (await call(app, "/api/console")).json()) as Console;
    const tasks = (await (await call(app, "/api/tasks")).json()) as { tasks: Task[] };
    const relations = (await (await call(app, "/api/relations")).json()) as RelationsResponse;
    expect(ready?.type === "ready" && ready.info).toEqual(info);
    expect(ready?.type === "ready" && ready.tasks).toEqual(tasks.tasks);
    expect(rel?.type === "relations" && rel.body).toEqual(relations);
  });
});

describe("GET /api/load：守衛", () => {
  it("Host 不是本機：擋掉", async () => {
    const res = await call(make(fakeReader()), "/api/load", { Host: "evil.example" });
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  it("Host 是 localhost:<埠>：放行（跟既有路由一樣經過 guard）", async () => {
    const res = await call(make(fakeReader()), "/api/load", { Host: `localhost:${PORT}` });
    expect(res.status).toBe(200);
  });

  it("回應文字掃不到權杖的樣子", async () => {
    const app = make(fakeReader());
    const text = await (await call(app, "/api/load")).text();
    expect(text).not.toMatch(/gh[pousr]_[A-Za-z0-9]{20,}|github_pat_|Bearer\s/);
  });
});
