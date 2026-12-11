import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync, closeSync, openSync, readSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createRoundsTail,
  readGraphqlFromRounds,
  STALE_AFTER_MIN,
  TAIL_BYTES,
  type TailOps,
} from "./dispatch-rounds-tail.ts";

const AT = "2026-12-11T12:00:00Z";
const AT_MS = Date.parse(AT);
const RESET_SEC = Math.floor(AT_MS / 1000) + 3600;

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "rounds-tail-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));
const p = (n = "rounds.jsonl") => join(dir, n);

function row(over: Record<string, unknown> = {}): string {
  return JSON.stringify({
    at: AT,
    github: { rest: { remaining: 10, limit: 20, reset: RESET_SEC }, graphql: { remaining: 4900, limit: 5000, reset: RESET_SEC } },
    running: [7],
    started: [8],
    halt: "secret-halt",
    ...over,
  });
}
const put = (text: string, name?: string) => writeFileSync(p(name), text);

const OK = {
  state: "ok",
  remaining: 4900,
  limit: 5000,
  reset_at: new Date(RESET_SEC * 1000).toISOString(),
  as_of: new Date(AT_MS).toISOString(),
};

describe("readGraphqlFromRounds：讀最後一行", () => {
  it("沒有檔：none", () => {
    expect(readGraphqlFromRounds(p("nope"), AT_MS)).toEqual({ state: "none" });
  });
  it("空檔與全空白：none", () => {
    put("");
    expect(readGraphqlFromRounds(p(), AT_MS)).toEqual({ state: "none" });
    put("  \n\n \t\n");
    expect(readGraphqlFromRounds(p(), AT_MS)).toEqual({ state: "none" });
  });
  it("一行，沒有結尾換行：ok，只有六個鍵以內", () => {
    put(row());
    const got = readGraphqlFromRounds(p(), AT_MS);
    expect(got).toEqual(OK);
    expect(Object.keys(got).sort()).toEqual(["as_of", "limit", "remaining", "reset_at", "state"]);
  });
  it("很多行取最後一行，後面有多個空行", () => {
    put(`${row({ github: { graphql: { remaining: 1, limit: 5000, reset: RESET_SEC } } })}\n${row()}\n\n  \n\n`);
    expect(readGraphqlFromRounds(p(), AT_MS)).toEqual(OK);
  });
  it("輸出不帶 running、started、halt、路徑", () => {
    put(row());
    const text = JSON.stringify(readGraphqlFromRounds(p(), AT_MS));
    for (const w of ["running", "started", "halt", "secret-halt", dir]) expect(text).not.toContain(w);
  });
  it("最後一行是壞 JSON：failed，不看前一行", () => {
    put(`${row()}\n{"at":\n`);
    expect(readGraphqlFromRounds(p(), AT_MS)).toEqual({ state: "failed" });
  });
  it("最後一行不是物件：failed", () => {
    for (const t of ["[1]", "42", "null", '"x"']) {
      put(`${row()}\n${t}\n`);
      expect(readGraphqlFromRounds(p(), AT_MS)).toEqual({ state: "failed" });
    }
  });
  it("沒有 github.graphql：none，即使前一行有", () => {
    put(`${row()}\n${row({ github: { rest: { remaining: 1, limit: 2, reset: RESET_SEC } } })}\n`);
    expect(readGraphqlFromRounds(p(), AT_MS)).toEqual({ state: "none" });
    put(`${row()}\n${row({ github: null })}\n`);
    expect(readGraphqlFromRounds(p(), AT_MS)).toEqual({ state: "none" });
  });
  it("graphql 缺欄位、非數字、負數：none", () => {
    const bad: unknown[] = [
      { limit: 5000, reset: RESET_SEC },
      { remaining: 1, reset: RESET_SEC },
      { remaining: 1, limit: 5000 },
      { remaining: "1", limit: 5000, reset: RESET_SEC },
      { remaining: 1, limit: null, reset: RESET_SEC },
      { remaining: -1, limit: 5000, reset: RESET_SEC },
      { remaining: 1, limit: -5, reset: RESET_SEC },
      { remaining: 1, limit: 5000, reset: -1 },
      "x",
    ];
    for (const g of bad) {
      put(row({ github: { graphql: g } }));
      expect(readGraphqlFromRounds(p(), AT_MS)).toEqual({ state: "none" });
    }
  });
  it("remaining 是 0 仍是 ok", () => {
    put(row({ github: { graphql: { remaining: 0, limit: 5000, reset: RESET_SEC } } }));
    expect(readGraphqlFromRounds(p(), AT_MS)).toMatchObject({ state: "ok", remaining: 0 });
  });
  it("reset 已過：none；剛好等於現在：ok", () => {
    put(row());
    expect(readGraphqlFromRounds(p(), RESET_SEC * 1000 + 1)).toEqual({ state: "none" });
    expect(readGraphqlFromRounds(p(), RESET_SEC * 1000)).toMatchObject({ state: "ok", stale: true });
  });
  it("at 壞掉：failed，而且在檢查 graphql 之前", () => {
    for (const at of ["yesterday", "2026-12-11 12:00:00", "2026-12-11T12:00:00.000Z", "2026-13-45T99:00:00Z", 5, null]) {
      put(row({ at }));
      expect(readGraphqlFromRounds(p(), AT_MS)).toEqual({ state: "failed" });
    }
    put(row({ at: "bad", github: {} }));
    expect(readGraphqlFromRounds(p(), AT_MS)).toEqual({ state: "failed" });
    const noAt = JSON.parse(row()) as Record<string, unknown>;
    delete noAt.at;
    put(JSON.stringify(noAt));
    expect(readGraphqlFromRounds(p(), AT_MS)).toEqual({ state: "failed" });
  });
});

describe("readGraphqlFromRounds：過舊", () => {
  const min = 60_000;
  it("門檻是 10 分鐘", () => expect(STALE_AFTER_MIN).toBe(10));
  it("剛好 10 分鐘不算，加 1 秒算", () => {
    put(row());
    expect(readGraphqlFromRounds(p(), AT_MS + 10 * min)).not.toHaveProperty("stale");
    expect(readGraphqlFromRounds(p(), AT_MS + 10 * min + 1000)).toMatchObject({ state: "ok", stale: true });
  });
  it("at 在未來不算過舊", () => {
    put(row());
    expect(readGraphqlFromRounds(p(), AT_MS - 5 * min)).not.toHaveProperty("stale");
  });
});

describe("readGraphqlFromRounds：讀不了", () => {
  it("是目錄：failed", () => {
    mkdirSync(p("d"));
    expect(readGraphqlFromRounds(p("d"), AT_MS)).toEqual({ state: "failed" });
  });
  it("沒有權限：failed", () => {
    put(row());
    chmodSync(p(), 0o000);
    // root 讀得開，這一條就沒有意義，跳過。
    let readable = true;
    try {
      closeSync(openSync(p(), "r"));
    } catch {
      readable = false;
    }
    if (readable) return;
    expect(readGraphqlFromRounds(p(), AT_MS)).toEqual({ state: "failed" });
  });
  it("一行超過 64 KB：failed", () => {
    put(`${row()}\n${row({ pad: "x".repeat(TAIL_BYTES + 10) })}\n`);
    expect(readGraphqlFromRounds(p(), AT_MS)).toEqual({ state: "failed" });
  });
  it("單一行剛好塞得進 64 KB：ok", () => {
    const pad = "x".repeat(TAIL_BYTES - row({ pad: "" }).length - 2);
    put(`${row()}\n${row({ pad })}\n`);
    expect(readGraphqlFromRounds(p(), AT_MS)).toEqual(OK);
  });
});

// 假的檔案操作：數位元組與呼叫次數。
function fakeOps(size: number, content: (pos: number, len: number) => Buffer, mtimeMs = 1): TailOps & {
  bytes: number;
  reads: number;
  stats: number;
  setSize(n: number): void;
} {
  let sz = size;
  const o = {
    bytes: 0,
    reads: 0,
    stats: 0,
    setSize(n: number) {
      sz = n;
      mtimeMs++;
    },
    statSync: () => {
      o.stats++;
      return { size: sz, mtimeMs, isFile: () => true };
    },
    openSync: () => 3,
    closeSync: () => {},
    readSync: (_fd: number, buf: Buffer, off: number, len: number, pos: number) => {
      o.reads++;
      const b = content(pos, len);
      b.copy(buf, off);
      o.bytes += b.length;
      return b.length;
    },
  };
  return o as never;
}

describe("只讀尾端", () => {
  const line = Buffer.from(`${row()}\n`);
  // 10 MB 的檔，除了尾端那一行以外全是空白。
  const BIG = 10 * 1024 * 1024;
  const tail = (pos: number, len: number): Buffer => {
    const b = Buffer.alloc(len, 0x20);
    const lineStart = BIG - line.length;
    for (let i = 0; i < len; i++) {
      const at = pos + i;
      if (at === lineStart - 1) b[i] = 0x0a;
      if (at >= lineStart) b[i] = line[at - lineStart]!;
    }
    return b;
  };

  it("10 MB 的檔，讀取總位元組 ≤ 64 KB", () => {
    const ops = fakeOps(BIG, tail);
    const r = createRoundsTail(ops)("/x", AT_MS);
    expect(r).toEqual(OK);
    expect(ops.bytes).toBeLessThanOrEqual(64 * 1024);
    expect(ops.bytes).toBeGreaterThan(0);
  });

  it("檔案沒變，連呼叫多次：readSync 一次，statSync 每次一次", () => {
    const ops = fakeOps(BIG, tail);
    const read = createRoundsTail(ops);
    for (let i = 0; i < 5; i++) expect(read("/x", AT_MS + i * 30_000)).toMatchObject({ state: "ok" });
    expect(ops.reads).toBe(1);
    expect(ops.stats).toBe(5);
  });

  it("size 或 mtime 變了才重讀", () => {
    const ops = fakeOps(BIG, tail);
    const read = createRoundsTail(ops);
    read("/x", AT_MS);
    ops.setSize(BIG);
    read("/x", AT_MS);
    expect(ops.reads).toBe(2);
  });

  it("快取時 stale 與 none 用新的 nowMs 重算", () => {
    const ops = fakeOps(BIG, tail);
    const read = createRoundsTail(ops);
    expect(read("/x", AT_MS)).not.toHaveProperty("stale");
    expect(read("/x", AT_MS + 11 * 60_000)).toMatchObject({ stale: true });
    expect(read("/x", RESET_SEC * 1000 + 5000)).toEqual({ state: "none" });
    expect(read("/x", AT_MS)).not.toHaveProperty("stale");
    expect(ops.reads).toBe(1);
  });

  it("壞掉的結果也快取，沒變不重讀", () => {
    const ops = fakeOps(9, () => Buffer.from("not json\n"));
    const read = createRoundsTail(ops);
    expect(read("/x", AT_MS)).toEqual({ state: "failed" });
    expect(read("/x", AT_MS)).toEqual({ state: "failed" });
    expect(ops.reads).toBe(1);
  });

  it("讀取丟錯不快取：下一次再試", () => {
    const ops = fakeOps(BIG, tail);
    let boom = true;
    const orig = ops.readSync;
    ops.readSync = ((...a: Parameters<typeof orig>) => {
      if (boom) throw new Error("EIO");
      return orig(...a);
    }) as typeof orig;
    const read = createRoundsTail(ops);
    expect(read("/x", AT_MS)).toEqual({ state: "failed" });
    boom = false;
    expect(read("/x", AT_MS)).toMatchObject({ state: "ok" });
  });

  it("真的檔案用預設操作也走得通", () => {
    put(row());
    expect(statSync(p()).size).toBeGreaterThan(0);
    expect(readSync).toBeTypeOf("function");
    expect(readGraphqlFromRounds(p(), AT_MS)).toEqual(OK);
  });
});
