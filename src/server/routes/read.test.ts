import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { Task } from "../../shared/model.ts";
import { createApp } from "../app.ts";
import { loadDispatchTable } from "../line/table.ts";
import { createSeedSource } from "../source/seed.ts";
import type { IssueRef, ReadSource } from "../source/types.ts";

const ROOT = resolve(import.meta.dirname, "..", "..", "..");
const PORT = 4873;
const HOST = `127.0.0.1:${PORT}`;
const table = loadDispatchTable(ROOT);

const closed: IssueRef = {
  number: 1,
  title: "關著的任務",
  body: "",
  state: "closed",
  labels: [],
  created_at: "2026-01-01T00:00:00Z",
  closed_at: "2026-01-05T08:30:00Z",
};
const open: IssueRef = { ...closed, number: 2, title: "開著的任務", state: "open" };
delete open.closed_at;

function make() {
  const reader = {
    ...createSeedSource(join(ROOT, "seed")),
    listTasks: async () => [closed, open],
    listPulls: async () => [],
    listSpecFiles: async () => [],
    getTimeline: async () => [],
  } as ReadSource;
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

describe("GET /api/tasks 的 closed_at", () => {
  it("關閉的任務帶 closed_at，等於來源給的", async () => {
    const res = await make().request("/api/tasks", { headers: { Host: HOST } });
    const { tasks } = (await res.json()) as { tasks: Task[] };
    expect(tasks.find((t) => t.number === 1)?.closed_at).toBe("2026-01-05T08:30:00Z");
  });

  it("開著的任務沒有 closed_at 這個欄位", async () => {
    const res = await make().request("/api/tasks", { headers: { Host: HOST } });
    const { tasks } = (await res.json()) as { tasks: Task[] };
    const t = tasks.find((x) => x.number === 2) as Task;
    expect("closed_at" in t).toBe(false);
  });
});
