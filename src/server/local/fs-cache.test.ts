import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { clearFsCache, createFsCache, listDirCached, readBytesCached, readJsonCached, readTextCached, type FsOps } from "./fs-cache.ts";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "fs-cache-"));
  clearFsCache();
});

// 數底層被呼叫幾次。
function counting() {
  const n = { read: 0, readdir: 0, stat: 0, lstat: 0 };
  const ops: Partial<FsOps> = {
    readFileSync: ((...a: Parameters<FsOps["readFileSync"]>) => {
      n.read++;
      return readFileSync(...a);
    }) as FsOps["readFileSync"],
    readdirSync: ((...a: Parameters<FsOps["readdirSync"]>) => {
      n.readdir++;
      return readdirSync(...a);
    }) as FsOps["readdirSync"],
  };
  return { n, ops };
}

describe("readTextCached", () => {
  it("讀兩次，第二次不碰底層的讀檔", () => {
    const f = join(dir, "a.txt");
    writeFileSync(f, "hello");
    const { n, ops } = counting();
    const c = createFsCache({ fs: ops });
    expect(c.readTextCached(f)).toBe("hello");
    expect(c.readTextCached(f)).toBe("hello");
    expect(n.read).toBe(1);
  });

  it("改內容（同大小）後內容變", () => {
    const f = join(dir, "a.txt");
    writeFileSync(f, "aaaa");
    expect(readTextCached(f)).toBe("aaaa");
    writeFileSync(f, "bbbb");
    // 把 mtime 往後推，避免同一個時間戳；ctime 本來就會變。
    utimesSync(f, new Date(Date.now() + 5000), new Date(Date.now() + 5000));
    expect(readTextCached(f)).toBe("bbbb");
  });

  it("改大小後內容變", () => {
    const f = join(dir, "a.txt");
    writeFileSync(f, "a");
    expect(readTextCached(f)).toBe("a");
    writeFileSync(f, "abcdef");
    expect(readTextCached(f)).toBe("abcdef");
  });

  it("不存在的路徑丟 ENOENT，檔案之後出現下一次讀得到", () => {
    const f = join(dir, "later.txt");
    expect(() => readTextCached(f)).toThrowError(expect.objectContaining({ code: "ENOENT" }));
    expect(() => readTextCached(f)).toThrowError(expect.objectContaining({ code: "ENOENT" }));
    writeFileSync(f, "now");
    expect(readTextCached(f)).toBe("now");
  });

  it("檔案被刪掉之後丟 ENOENT，不回舊的那一筆", () => {
    const f = join(dir, "gone.txt");
    writeFileSync(f, "x");
    expect(readTextCached(f)).toBe("x");
    rmSync(f);
    expect(() => readTextCached(f)).toThrowError(expect.objectContaining({ code: "ENOENT" }));
  });
});

describe("readBytesCached", () => {
  it("回原始位元組，第二次不碰底層", () => {
    const f = join(dir, "b.bin");
    writeFileSync(f, new Uint8Array([1, 2, 3, 255]));
    const { n, ops } = counting();
    const c = createFsCache({ fs: ops });
    expect(Array.from(c.readBytesCached(f))).toEqual([1, 2, 3, 255]);
    expect(Array.from(c.readBytesCached(f))).toEqual([1, 2, 3, 255]);
    expect(n.read).toBe(1);
    expect(Array.from(readBytesCached(f))).toEqual([1, 2, 3, 255]);
  });
});

describe("readJsonCached", () => {
  it("連解析的結果一起快取：同一個物件、不再讀檔", () => {
    const f = join(dir, "a.json");
    writeFileSync(f, '{"a":[1,2]}');
    const { n, ops } = counting();
    const c = createFsCache({ fs: ops });
    const one = c.readJsonCached<{ a: number[] }>(f);
    const two = c.readJsonCached<{ a: number[] }>(f);
    expect(one).toEqual({ a: [1, 2] });
    expect(two).toBe(one);
    expect(n.read).toBe(1);
  });

  it("內容變了回新的解析結果", () => {
    const f = join(dir, "a.json");
    writeFileSync(f, '{"v":1}');
    expect(readJsonCached(f)).toEqual({ v: 1 });
    writeFileSync(f, '{"v":22}');
    expect(readJsonCached(f)).toEqual({ v: 22 });
  });

  it("解析失敗丟 SyntaxError，不快取；修好之後讀得到", () => {
    const f = join(dir, "bad.json");
    writeFileSync(f, "{不是 json");
    expect(() => readJsonCached(f)).toThrow(SyntaxError);
    expect(() => readJsonCached(f)).toThrow(SyntaxError);
    writeFileSync(f, '{"ok":true}');
    expect(readJsonCached(f)).toEqual({ ok: true });
  });

  it("回傳型別是唯讀：呼叫端改它編譯失敗", () => {
    const f = join(dir, "a.json");
    writeFileSync(f, '{"a":[1]}');
    const v = readJsonCached<{ a: number[] }>(f);
    const never = (): void => {
      // @ts-expect-error DeepReadonly 不准改
      v.a.push(2);
    };
    expect(never).toBeTypeOf("function");
  });
});

describe("listDirCached", () => {
  it("簽名不變回同一個物件，第二次不再 readdir 之外的讀檔", () => {
    writeFileSync(join(dir, "a.json"), "1");
    writeFileSync(join(dir, "b.json"), "22");
    const one = listDirCached(dir);
    const two = listDirCached(dir);
    expect(two).toBe(one);
    expect(one.names).toEqual(["a.json", "b.json"]);
  });

  it("加檔，簽名變", () => {
    writeFileSync(join(dir, "a.json"), "1");
    const one = listDirCached(dir);
    writeFileSync(join(dir, "b.json"), "1");
    const two = listDirCached(dir);
    expect(two).not.toBe(one);
    expect(two.signature).not.toBe(one.signature);
    expect(two.names).toEqual(["a.json", "b.json"]);
  });

  it("改一個檔的大小，簽名變", () => {
    const f = join(dir, "a.json");
    writeFileSync(f, "1");
    const one = listDirCached(dir);
    writeFileSync(f, "1234");
    const two = listDirCached(dir);
    expect(two.signature).not.toBe(one.signature);
  });

  it("給 suffix：只列、只簽名那種檔，別種檔變了簽名不變", () => {
    writeFileSync(join(dir, "a.json"), "1");
    const one = listDirCached(dir, { suffix: ".json" });
    writeFileSync(join(dir, "note.txt"), "x");
    const two = listDirCached(dir, { suffix: ".json" });
    expect(two).toBe(one);
    expect(two.names).toEqual(["a.json"]);
    expect(listDirCached(dir).names).toEqual(["a.json", "note.txt"]);
  });

  it("目錄不存在丟 ENOENT", () => {
    expect(() => listDirCached(join(dir, "nope"))).toThrowError(expect.objectContaining({ code: "ENOENT" }));
  });
});

describe("不寫檔", () => {
  it("讀完，目錄內容與修改時間不變", () => {
    writeFileSync(join(dir, "a.json"), '{"a":1}');
    writeFileSync(join(dir, "b.txt"), "x");
    const snap = () => ({
      names: readdirSync(dir).sort(),
      dirM: statSync(dir).mtimeMs,
      m: readdirSync(dir).sort().map((n) => statSync(join(dir, n)).mtimeMs),
    });
    const before = snap();
    readJsonCached(join(dir, "a.json"));
    readTextCached(join(dir, "b.txt"));
    readBytesCached(join(dir, "b.txt"));
    listDirCached(dir);
    expect(snap()).toEqual(before);
  });
});

describe("總量上限", () => {
  it("超過就丟最久沒讀的，再讀會重讀", () => {
    const a = join(dir, "a.txt");
    const b = join(dir, "b.txt");
    const c2 = join(dir, "c.txt");
    writeFileSync(a, "1234");
    writeFileSync(b, "1234");
    writeFileSync(c2, "1234");
    const { n, ops } = counting();
    const c = createFsCache({ limitBytes: 8, fs: ops });
    c.readTextCached(a);
    c.readTextCached(b);
    expect(n.read).toBe(2);
    c.readTextCached(a); // a 變成最新，b 最舊
    expect(n.read).toBe(2);
    c.readTextCached(c2); // 12 > 8，丟 b
    expect(n.read).toBe(3);
    c.readTextCached(a);
    expect(n.read).toBe(3);
    c.readTextCached(b); // 被丟過，重讀
    expect(n.read).toBe(4);
  });

  it("單一檔案大於上限：讀了照回，不放進快取，也不丟別人", () => {
    const small = join(dir, "s.txt");
    const big = join(dir, "big.txt");
    writeFileSync(small, "12");
    writeFileSync(big, "1234567890");
    const { n, ops } = counting();
    const c = createFsCache({ limitBytes: 5, fs: ops });
    c.readTextCached(small);
    expect(c.readTextCached(big)).toBe("1234567890");
    expect(c.readTextCached(big)).toBe("1234567890");
    expect(n.read).toBe(3); // small 一次、big 兩次
    c.readTextCached(small);
    expect(n.read).toBe(3); // small 還在
  });
});
