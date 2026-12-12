import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { RelationsResponse } from "../shared/model.ts";
import { createApp } from "./app.ts";
import { loadDispatchTable } from "./line/table.ts";
import { createSeedSource } from "./source/seed.ts";
import type { IssueRef, RawRelations, ReadSource } from "./source/types.ts";

const ROOT = resolve(import.meta.dirname, "..", "..");
const PORT = 4871;
const HOST = `127.0.0.1:${PORT}`;
const table = loadDispatchTable(ROOT);

const issue = (number: number): IssueRef => ({
  number,
  title: `任務 ${number}`,
  body: "blocked by #99",
  state: "open",
  labels: [],
  created_at: "2026-01-01T00:00:00Z",
});

function fakeReader(raws: Record<number, RawRelations | Error>, listTasks?: () => Promise<IssueRef[]>): ReadSource {
  const base = createSeedSource(join(ROOT, "seed"));
  return {
    ...base,
    listTasks: listTasks ?? (async () => [issue(1), issue(2), issue(3)]),
    listPulls: async () => [],
    listSpecFiles: async () => [],
    getTimeline: async () => [],
    getRelations: async (n: number) => {
      const r = raws[n];
      if (r instanceof Error) throw r;
      if (!r) throw new Error("沒有這筆");
      return r;
    },
  } as ReadSource;
}

function make(reader: ReadSource | undefined) {
  return createApp({
    port: PORT,
    repo: "a/b",
    source: "seed",
    hasCredential: () => false,
    webRoot: "/nonexistent",
    reader,
    line: { table, account: "seed-owner", dispatchRecords: () => ({}), traces: () => ({ get: () => [] }) },
  });
}
const get = (app: ReturnType<typeof make>, path = "/api/relations") => app.request(path, { headers: { Host: HOST } });
const none: RawRelations = { sub_issues: [], blocked_by: [], mentioned_by: [] };

describe("GET /api/relations：seed-fail=relations", () => {
  const reader = () => fakeReader({ 1: none, 2: none, 3: none });
  it("seed 模式：502", async () => {
    const res = await get(make(reader()), "/api/relations?seed-fail=relations");
    expect(res.status).toBe(502);
  });
  it("seed 模式帶 relations-once：被忽略，照讀", async () => {
    const res = await get(make(reader()), "/api/relations?seed-fail=relations-once");
    expect(res.status).toBe(200);
  });
  it("github 模式帶同一個參數：回應與沒帶完全相同", async () => {
    const mk = () =>
      createApp({
        port: PORT,
        repo: "a/b",
        source: "github",
        hasCredential: () => true,
        webRoot: "/nonexistent",
        reader: reader(),
        line: { table, account: "seed-owner", dispatchRecords: () => ({}), traces: () => ({ get: () => [] }) },
      });
    const withParam = await get(mk(), "/api/relations?seed-fail=relations");
    const without = await get(mk(), "/api/relations");
    expect(withParam.status).toBe(200);
    expect(await withParam.text()).toBe(await without.text());
  });
});

describe("GET /api/relations", () => {
  it("成功：200，關係算好", async () => {
    const reader = fakeReader({
      1: { ...none, sub_issues: [2], mentioned_by: [3] },
      2: { ...none, parent: 1, blocked_by: [3] },
      3: none,
    });
    const res = await get(make(reader));
    expect(res.status).toBe(200);
    const { relations } = (await res.json()) as RelationsResponse;
    expect(relations[1]).toMatchObject({ status: "ok", children: [2], mentioned_by: [3] });
    expect(relations[2]).toMatchObject({ status: "ok", parent: 1, blocked_by: [3] });
    expect(relations[3]).toMatchObject({ status: "ok", blocks: [2] });
  });

  it("某一筆失敗：200，那一筆 unreadable 帶原文，其他筆照常", async () => {
    const reader = fakeReader({ 1: none, 2: new Error("GitHub 說不行"), 3: { ...none, blocked_by: [2] } });
    const res = await get(make(reader));
    expect(res.status).toBe(200);
    const { relations } = (await res.json()) as RelationsResponse;
    expect(relations[2]).toMatchObject({ status: "unreadable", reason: "GitHub 說不行", blocks: [] });
    expect(relations[1]?.status).toBe("ok");
    expect(relations[3]).toMatchObject({ status: "ok", blocked_by: [2] });
  });

  it("沒有 reader：200，最上層 status 是 no-credential，relations 是空的，不是 404", async () => {
    const res = await get(make(undefined));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "no-credential", relations: {} });
  });

  it("有 reader：最上層 status 是 ok", async () => {
    const res = await get(make(fakeReader({ 1: none, 2: none, 3: none })));
    const body = (await res.json()) as RelationsResponse;
    expect(body.status).toBe("ok");
  });

  it("列任務失敗：502 帶原文", async () => {
    const reader = fakeReader({}, async () => {
      throw new Error("列不出來");
    });
    const res = await get(make(reader));
    expect(res.status).toBe(502);
    expect(await res.text()).toContain("列不出來");
  });

  it("同一份假資料連打兩次，回應相同", async () => {
    const app = make(fakeReader({ 1: { ...none, sub_issues: [2] }, 2: { ...none, parent: 1 }, 3: none }));
    const a = await (await get(app)).text();
    const b = await (await get(app)).text();
    expect(a).toBe(b);
  });

  it("每一次請求重讀，不快取", async () => {
    let calls = 0;
    const reader = fakeReader({ 1: none, 2: none, 3: none });
    const wrapped = {
      ...reader,
      getRelations: async (n: number) => {
        calls++;
        return reader.getRelations(n);
      },
    } as ReadSource;
    const app = make(wrapped);
    await get(app);
    await get(app);
    expect(calls).toBe(6);
  });

  it("回應文字掃不到權杖的樣子", async () => {
    const text = await (await get(make(fakeReader({ 1: none, 2: none, 3: none })))).text();
    expect(text).not.toMatch(/gh[pousr]_[A-Za-z0-9]{20,}|github_pat_|Bearer\s/);
  });

  it("只有 GET", async () => {
    const res = await make(fakeReader({})).request("/api/relations", { method: "POST", headers: { Host: HOST, Origin: `http://${HOST}` } });
    expect(res.status).not.toBe(200);
  });
});
