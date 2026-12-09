import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "./app.ts";

const PORT = 4871;
const HOST = `127.0.0.1:${PORT}`;

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function make(files: Record<string, string>) {
  const d = mkdtempSync(join(tmpdir(), "blockhelp-route-"));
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
  return {
    d,
    get: () => app.request("/api/block-help", { headers: { Host: HOST } }),
    send: (method: string) => app.request("/api/block-help", { method, headers: { Host: HOST, Origin: `http://${HOST}` } }),
  };
}

const CONTEXT = `### 區塊說明

#### 狀態

##### 這一區是什麼

一。

##### 名詞與筆數

二。

### 學習順序

1. 站

### 站 (station)

站是一道工序。
`;

describe("GET /api/block-help", () => {
  it("CONTEXT.md 在時回 ok 與 blocks、lessons", async () => {
    const res = await make({ "CONTEXT.md": CONTEXT }).get();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ok");
    expect(body.blocks.map((b: { name: string }) => b.name)).toEqual(["狀態"]);
    expect(body.lessons).toEqual([{ order: 1, name: "站", body: "站是一道工序。" }]);
  });

  it("檔案不存在回 unreadable 加原因", async () => {
    const body = await (await make({}).get()).json();
    expect(body.status).toBe("unreadable");
    expect(typeof body.reason).toBe("string");
    expect(body.reason).not.toBe("");
  });

  it("不快取：檔案改了下一次請求就看到", async () => {
    const m = make({ "CONTEXT.md": CONTEXT });
    await m.get();
    writeFileSync(join(m.d, "CONTEXT.md"), CONTEXT.replace("一。", "新的。"));
    const body = await (await m.get()).json();
    expect(body.blocks[0].what).toBe("新的。");
  });

  it("沒有 POST、PUT、DELETE 版本", async () => {
    const m = make({ "CONTEXT.md": CONTEXT });
    for (const method of ["POST", "PUT", "DELETE"]) {
      const res = await m.send(method);
      expect(res.status).toBeGreaterThanOrEqual(400);
    }
  });
});
