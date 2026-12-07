import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createApp } from "../app.ts";
import { createMonitorLogWriter } from "./writer.ts";

function opts() {
  return { port: 4870, repo: "a/b", source: "github" as const, hasCredential: () => false, webRoot: "/nonexistent" };
}

describe("接進 app", () => {
  it("沒給 monitorLog 時沒有任何檔案出現", async () => {
    const dir = mkdtempSync(join(tmpdir(), "mlog-"));
    const app = createApp(opts());
    const res = await app.request("http://127.0.0.1:4870/api/health", { headers: { host: "127.0.0.1:4870" } });
    expect(res.status).toBe(200);
    expect(existsSync(join(dir, "console.jsonl"))).toBe(false);
  });

  it("給了才寫，被 guard 擋下的請求也記一行", async () => {
    const dir = mkdtempSync(join(tmpdir(), "mlog-"));
    const file = join(dir, "m", "console.jsonl");
    const app = createApp({ ...opts(), monitorLog: createMonitorLogWriter({ file, retentionDays: 30, now: () => Date.now() }) });
    await app.request("http://127.0.0.1:4870/api/health", { headers: { host: "127.0.0.1:4870" } });
    await app.request("http://evil.example/api/health", { headers: { host: "evil.example" } });
    const rows = readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l) as { path: string; status: number });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ path: "/api/health", status: 200 });
    expect(rows[1]!.status).toBe(403);
  });
});

describe("main 與 .gitignore", () => {
  it("main 只在 github 模式建 writer", () => {
    const src = readFileSync(join(__dirname, "..", "main.ts"), "utf8");
    expect(src).toMatch(/config\.source === "github"\s*\?\s*createMonitorLogWriter/);
  });

  it(".gitignore 含 .factory/monitor/", () => {
    const ignore = readFileSync(join(__dirname, "..", "..", "..", ".gitignore"), "utf8");
    expect(ignore.split("\n")).toContain(".factory/monitor/");
  });
});
