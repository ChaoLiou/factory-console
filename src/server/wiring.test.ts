import { describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createApp } from "./app.ts";
import { loadDispatchTable } from "./line/table.ts";
import { buildReader } from "./main.ts";
import { createMonitorLogWriter } from "./monitor-log/writer.ts";
import type { OctokitLike } from "./source/github.ts";

const ROOT = resolve(import.meta.dirname, "..", "..");

function fakeOctokit(): { octokit: OctokitLike; sent: Record<string, unknown>[] } {
  const sent: Record<string, unknown>[] = [];
  return {
    sent,
    octokit: {
      async request(_route, params = {}) {
        sent.push(params);
        return { data: [], headers: { etag: "W/\"1\"" } } as { data: unknown };
      },
    },
  };
}

describe("讀取一次之後的本機日誌", () => {
  it("只含時間、路徑樣板、狀態碼、錯誤種類，不含任務內容或 ETag", async () => {
    const dir = mkdtempSync(join(tmpdir(), "wiring-log-"));
    const file = join(dir, "console.jsonl");
    const built = buildReader({ source: "seed", seedDir: join(ROOT, "seed"), seedDelayMs: 0, owner: "a", repo: "b", now: () => 0 });
    const app = createApp({
      port: 4870, repo: "a/b", source: "github", hasCredential: () => true, webRoot: "/x",
      reader: built.reader!,
      line: { table: loadDispatchTable(ROOT), account: null, dispatchRecords: () => ({}), traces: () => ({ get: () => [] }) },
      monitorLog: createMonitorLogWriter({ file, retentionDays: 30, now: () => Date.now() }),
    });
    const res = await app.request("/api/tasks", { headers: { Host: "127.0.0.1:4870" } });
    expect(res.status).toBe(200);
    const rows = readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l) as Record<string, unknown>);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(Object.keys(r).sort()).toEqual(["kind", "path", "status", "t"]);
    expect(readFileSync(file, "utf8")).not.toMatch(/etag|W\/|title|body/i);
  });
});

describe("main 接線：buildReader", () => {
  it("github 模式組出來的是包過的：有快取控制，請求層帶 if-none-match", async () => {
    const { octokit, sent } = fakeOctokit();
    const built = buildReader({
      source: "github",
      seedDir: join(ROOT, "seed"),
      seedDelayMs: 0,
      octokit,
      owner: "a",
      repo: "b",
      now: () => 0,
    });
    expect(built.cache).toBeDefined();
    await built.reader!.listTasks();
    await built.reader!.listTasks();
    const headers = sent[1]?.headers as Record<string, string> | undefined;
    expect(headers?.["if-none-match"]).toBe('W/"1"');
  });

  it("seed 模式兩層都不包", () => {
    const built = buildReader({ source: "seed", seedDir: join(ROOT, "seed"), seedDelayMs: 0, owner: "a", repo: "b", now: () => 0 });
    expect(built.cache).toBeUndefined();
    expect("refreshTask" in built.reader!).toBe(false);
  });
});
