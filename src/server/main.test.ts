import { describe, expect, it } from "vitest";
import { createServer } from "node:net";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { startServer, createLineContext, BIND_HOSTNAME, DEFAULT_PORT } from "./main.ts";

describe("main", () => {
  it("local_path 指到沒有 dispatch.py 的目錄，啟動失敗", () => {
    const dir = mkdtempSync(join(tmpdir(), "no-dispatch-main-"));
    expect(() => createLineContext({ source: "github", local_path: dir }, dir)).toThrow(/dispatch\.py/);
  });

  it("local_path 對的時候讀得出派工表；seed 模式的派工紀錄讀 seed/", () => {
    const root = resolve(import.meta.dirname, "..", "..");
    const ctx = createLineContext({ source: "seed", local_path: root }, root);
    expect(ctx.table.statusLabels.has("fac-ready")).toBe(true);
    expect(ctx.dispatchRecords()[103]?.phase).toBe("requirements-generated");
  });

  it("綁的位址寫死 127.0.0.1，預設埠 4870", () => {
    expect(BIND_HOSTNAME).toBe("127.0.0.1");
    expect(DEFAULT_PORT).toBe(4870);
  });

  it("綁不上時 reject，不退回別的埠", async () => {
    const blocker = createServer();
    await new Promise<void>((r) => blocker.listen(0, "127.0.0.1", r));
    const port = (blocker.address() as { port: number }).port;
    await expect(
      startServer({ port, repo: "a/b", source: "seed", hasCredential: () => false, webRoot: "/x" }),
    ).rejects.toThrow();
    blocker.close();
  });

  it("綁上時只聽 127.0.0.1", async () => {
    const s = await startServer({ port: 0, repo: "a/b", source: "seed", hasCredential: () => false, webRoot: "/x" });
    expect(s.address.address).toBe("127.0.0.1");
    s.close();
  });
});
