import { chmod, mkdtemp, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cachePath, createDiskStore, type DiskSnapshot } from "./disk-store.ts";

const REPO = "acme/widgets";
const NOW = Date.parse("2026-12-10T12:00:00Z");
const HOUR = 3600 * 1000;

async function tmp(): Promise<string> {
  return mkdtemp(join(tmpdir(), "disk-store-"));
}

function snapshot(): DiskSnapshot {
  return {
    version: 1,
    repo: REPO,
    tasks: {
      "12": {
        at: NOW - HOUR,
        timeline: [{ type: "commented", body: "你好", at: "2026-12-01T00:00:00Z", actor: "a" }],
        relations: { sub_issues: [], blocked_by: [], mentioned_by: [3] },
      },
    },
    pulls: {
      "40": {
        updated_at: "2026-12-02T00:00:00Z",
        at: NOW - HOUR,
        value: { number: 40, title: "t" } as never,
      },
    },
    blobs: { abc123: "# 規格" },
  };
}

function store(file: string) {
  return createDiskStore({ file, repo: REPO, now: () => NOW });
}

describe("cachePath", () => {
  it("落在 <home>/.local/share/factory-console/cache/<owner>__<repo>.json", () => {
    expect(cachePath("/home/u", "acme", "widgets")).toBe(
      "/home/u/.local/share/factory-console/cache/acme__widgets.json",
    );
  });

  it("兩個 repo 的路徑不同", () => {
    expect(cachePath("/home/u", "acme", "widgets")).not.toBe(cachePath("/home/u", "acme", "gadgets"));
    expect(cachePath("/home/u", "acme", "widgets")).not.toBe(cachePath("/home/u", "other", "widgets"));
  });
});

describe("createDiskStore.save / load", () => {
  it("save 之後 load 回同樣的內容", async () => {
    const dir = await tmp();
    const s = store(join(dir, "cache", "a.json"));
    await s.save(snapshot());
    expect(await s.load()).toEqual(snapshot());
  });

  it("空的 tasks、pulls、blobs 讀回來還是空的，不是 undefined", async () => {
    const dir = await tmp();
    const s = store(join(dir, "a.json"));
    const empty: DiskSnapshot = { version: 1, repo: REPO, tasks: {}, pulls: {}, blobs: {} };
    await s.save(empty);
    expect(await s.load()).toEqual(empty);
  });

  it("寫完的檔案不含 Authorization、etag、權杖字串", async () => {
    const dir = await tmp();
    const file = join(dir, "a.json");
    await store(file).save(snapshot());
    const text = (await readFile(file, "utf8")).toLowerCase();
    expect(text).not.toContain("authorization");
    expect(text).not.toContain("etag");
    expect(text).not.toContain("ghp_");
  });

  it("目錄 0700、檔案 0600，沒有留下暫存檔", async () => {
    const dir = await tmp();
    const sub = join(dir, "cache");
    const file = join(sub, "a.json");
    await store(file).save(snapshot());
    expect((await stat(sub)).mode & 0o777).toBe(0o700);
    expect((await stat(file)).mode & 0o777).toBe(0o600);
    expect(await readdir(sub)).toEqual(["a.json"]);
  });

  it("再存一次整份覆蓋", async () => {
    const dir = await tmp();
    const s = store(join(dir, "a.json"));
    await s.save(snapshot());
    const next: DiskSnapshot = { ...snapshot(), tasks: {}, blobs: {} };
    await s.save(next);
    expect(await s.load()).toEqual(next);
  });

  it("寫失敗丟例外（目錄唯讀）", async () => {
    const dir = await tmp();
    await chmod(dir, 0o500);
    try {
      if (process.getuid?.() === 0) return; // root 不受唯讀限制
      await expect(store(join(dir, "a.json")).save(snapshot())).rejects.toThrow();
    } finally {
      await chmod(dir, 0o700);
    }
  });
});

describe("createDiskStore.load 壞檔當沒有，不丟例外、不刪檔", () => {
  async function bad(content: string | undefined) {
    const dir = await tmp();
    const file = join(dir, "a.json");
    if (content !== undefined) await writeFile(file, content);
    expect(await store(file).load()).toBeUndefined();
    if (content !== undefined) expect(await readFile(file, "utf8")).toBe(content);
  }
  const mod = (f: (s: Record<string, unknown>) => void) => {
    const s = snapshot() as unknown as Record<string, unknown>;
    f(s);
    return JSON.stringify(s);
  };

  it("檔案不存在", () => bad(undefined));
  it("不是 JSON", () => bad("{not json"));
  it("被截斷", () => bad(JSON.stringify(snapshot()).slice(0, 40)));
  it("JSON 但不是物件", () => bad("[1,2]"));
  it("version 不是 1", () => bad(mod((s) => (s.version = 2))));
  it("repo 不符", () => bad(mod((s) => (s.repo = "acme/other"))));
  it("tasks 型別不對", () => bad(mod((s) => (s.tasks = []))));
  it("任務欄位型別不對", () => bad(mod((s) => (s.tasks = { "1": { at: "x", timeline: [], relations: {} } }))));
  it("pulls 欄位型別不對", () => bad(mod((s) => (s.pulls = { "1": { updated_at: 5, at: 1, value: {} } }))));
  it("blobs 內容不是字串", () => bad(mod((s) => (s.blobs = { a: 1 }))));
  it("任務的 at 是未來", () =>
    bad(
      mod((s) => (s.tasks = { "1": { at: NOW + HOUR, timeline: [], relations: { sub_issues: [] } } })),
    ));
  it("PR 的 at 是未來", () =>
    bad(mod((s) => (s.pulls = { "1": { updated_at: "x", at: NOW + HOUR, value: {} } }))));
});
