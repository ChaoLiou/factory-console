import { describe, expect, it } from "vitest";
import { createServer } from "node:net";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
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

  describe("動作紀錄索引", () => {
    function traceDoc(task: number, spanId: string) {
      const a = (key: string, value: object) => ({ key, value });
      return JSON.stringify({
        resourceSpans: [{ scopeSpans: [{ spans: [{
          spanId, startTimeUnixNano: "1767225600000000000",
          attributes: [
            a("fac.task", { intValue: String(task) }),
            a("fac.skill", { stringValue: "fac-implement" }),
            a("fac.result", { stringValue: "success" }),
          ],
        }] }] }],
      });
    }

    function fixture(): string {
      const real = resolve(import.meta.dirname, "..", "..");
      const dir = mkdtempSync(join(tmpdir(), "line-ctx-"));
      mkdirSync(join(dir, ".factory", "traces"), { recursive: true });
      mkdirSync(join(dir, "seed", "traces"), { recursive: true });
      copyFileSync(join(real, ".factory", "dispatch.py"), join(dir, ".factory", "dispatch.py"));
      return dir;
    }

    it("github 模式讀 <local_path>/.factory/traces，不讀 seed/traces", () => {
      const dir = fixture();
      writeFileSync(join(dir, ".factory", "traces", "a.json"), traceDoc(7, "g1"));
      writeFileSync(join(dir, "seed", "traces", "b.json"), traceDoc(7, "s1"));
      const ctx = createLineContext({ source: "github", local_path: dir }, dir);
      expect(ctx.traces().get(7, "實作").map((r) => r.id)).toEqual(["g1"]);
    });

    it("seed 模式讀 <root>/seed/traces，看不到 .factory/traces 的檔案", () => {
      const dir = fixture();
      writeFileSync(join(dir, ".factory", "traces", "a.json"), traceDoc(7, "g1"));
      writeFileSync(join(dir, "seed", "traces", "b.json"), traceDoc(8, "s1"));
      const ctx = createLineContext({ source: "seed", local_path: dir }, dir);
      const index = ctx.traces();
      expect(index.get(7, "實作")).toEqual([]);
      expect(index.get(8, "實作").map((r) => r.id)).toEqual(["s1"]);
    });

    it("每次呼叫重讀，改了檔案第二次反映改動", () => {
      const dir = fixture();
      const file = join(dir, ".factory", "traces", "a.json");
      writeFileSync(file, traceDoc(7, "g1"));
      const ctx = createLineContext({ source: "github", local_path: dir }, dir);
      expect(ctx.traces().get(7, "實作").map((r) => r.id)).toEqual(["g1"]);
      writeFileSync(file, traceDoc(7, "g2"));
      expect(ctx.traces().get(7, "實作").map((r) => r.id)).toEqual(["g2"]);
      rmSync(file);
      expect(ctx.traces().get(7, "實作")).toEqual([]);
    });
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
