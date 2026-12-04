import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "./app.ts";

const PORT = 4870;
const HOST = `127.0.0.1:${PORT}`;

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function make(files: Record<string, string>) {
  const d = mkdtempSync(join(tmpdir(), "glossary-route-"));
  dirs.push(d);
  for (const [n, c] of Object.entries(files)) writeFileSync(join(d, n), c);
  const app = createApp({
    port: PORT,
    repo: "a/b",
    source: "seed",
    hasCredential: () => false,
    webRoot: "/nonexistent",
    glossaryDir: d,
  });
  return { d, get: () => app.request("/api/glossary", { headers: { Host: HOST } }) };
}

const CONTEXT = "### 站 (station)\n\n站是一道工序。\n";
const CLAUDE = "| `fac-triage` | 待分辨 |\n";

describe("GET /api/glossary", () => {
  it("兩份都在回 ok，missing 是空的，CSP 照舊", async () => {
    const res = await make({ "CONTEXT.md": CONTEXT, "CLAUDE.md": CLAUDE }).get();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-security-policy")).toMatch(/^default-src 'self'/);
    const body = await res.json();
    expect(body.status).toBe("ok");
    expect(body.missing).toEqual([]);
    expect(body.entries.map((e: { term: string }) => e.term)).toEqual(["站", "station", "fac-triage"]);
  });

  it("拿掉 CLAUDE.md 回 ok，missing 是 [CLAUDE.md]", async () => {
    const body = await (await make({ "CONTEXT.md": CONTEXT }).get()).json();
    expect(body.status).toBe("ok");
    expect(body.missing).toEqual(["CLAUDE.md"]);
  });

  it("兩份都拿掉回 unreadable 加原因", async () => {
    const body = await (await make({}).get()).json();
    expect(body.status).toBe("unreadable");
    expect(typeof body.reason).toBe("string");
  });

  it("不快取：檔案改了下一次請求就看到", async () => {
    const m = make({ "CONTEXT.md": CONTEXT });
    await m.get();
    writeFileSync(join(m.d, "CONTEXT.md"), "### 關卡 (gate)\n\n新的。\n");
    const body = await (await m.get()).json();
    expect(body.entries.map((e: { term: string }) => e.term)).toEqual(["關卡", "gate"]);
  });
});
