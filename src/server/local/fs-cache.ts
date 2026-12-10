import { lstatSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

// src/server/ 唯一碰 readdirSync、readFileSync 的檔案。
// 快取只在記憶體，這個模組不寫任何檔案。簽名沒變就回上次的結果，變了才重讀。

// 總量上限。以 stat 的 size 加總。之後要調只改這一處。
const LIMIT_BYTES = 128 * 1024 * 1024;

export type DeepReadonly<T> = T extends (...args: never[]) => unknown
  ? T
  : T extends readonly (infer U)[]
    ? readonly DeepReadonly<U>[]
    : T extends object
      ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
      : T;

// 測試用：換掉底層，數它被呼叫幾次。
export interface FsOps {
  readFileSync: typeof readFileSync;
  readdirSync: typeof readdirSync;
  statSync: typeof statSync;
  lstatSync: typeof lstatSync;
}

export interface DirListing {
  readonly names: readonly string[];
  readonly signature: string;
}

interface Entry {
  signature: string;
  value: unknown;
  size: number;
}

export interface FsCache {
  readTextCached(path: string): string;
  readBytesCached(path: string): Uint8Array;
  readJsonCached<T = unknown>(path: string): DeepReadonly<T>;
  // suffix：只列、只簽名檔名以它結尾的。不給就全部。
  listDirCached(dir: string, o?: { suffix?: string }): DirListing;
  clearFsCache(): void;
}

export function createFsCache(opts: { limitBytes?: number; fs?: Partial<FsOps> } = {}): FsCache {
  const limit = opts.limitBytes ?? LIMIT_BYTES;
  const fs: FsOps = { readFileSync, readdirSync, statSync, lstatSync, ...opts.fs };
  // Map 的插入順序就是新舊：最前面最久沒被讀。
  const entries = new Map<string, Entry>();
  let total = 0;

  function drop(key: string): void {
    const e = entries.get(key);
    if (e === undefined) return;
    total -= e.size;
    entries.delete(key);
  }

  function put(key: string, e: Entry): void {
    drop(key);
    // 單一檔案大於上限：不放進去，也不丟別人。
    if (e.size > limit) return;
    entries.set(key, e);
    total += e.size;
    for (const k of entries.keys()) {
      if (total <= limit) break;
      if (k === key) continue;
      drop(k);
    }
  }

  function hit(key: string, signature: string): Entry | undefined {
    const e = entries.get(key);
    if (e === undefined || e.signature !== signature) return undefined;
    // 讀到就變成最新。
    entries.delete(key);
    entries.set(key, e);
    return e;
  }

  function fileSignature(path: string): { signature: string; size: number } {
    const s = fs.statSync(path, { bigint: true });
    return { signature: `${s.size}:${s.mtimeNs}:${s.ctimeNs}:${s.ino}`, size: Number(s.size) };
  }

  // stat 或讀取丟錯：原樣丟出，不快取，也不留下舊的那一筆。
  function cached<V>(kind: string, path: string, load: () => V): V {
    const key = `${kind}\0${path}`;
    let sig: { signature: string; size: number };
    try {
      sig = fileSignature(path);
    } catch (err) {
      drop(key);
      throw err;
    }
    const found = hit(key, sig.signature);
    if (found !== undefined) return found.value as V;
    let value: V;
    try {
      value = load();
    } catch (err) {
      drop(key);
      throw err;
    }
    put(key, { signature: sig.signature, value, size: sig.size });
    return value;
  }

  return {
    readTextCached(path) {
      return cached("text", path, () => fs.readFileSync(path, "utf8"));
    },
    readBytesCached(path) {
      return cached("bytes", path, () => {
        const b = fs.readFileSync(path);
        return new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
      });
    },
    readJsonCached<T = unknown>(path: string): DeepReadonly<T> {
      // 解析失敗丟 SyntaxError，cached 不存失敗的那一筆。
      return cached("json", path, () => JSON.parse(fs.readFileSync(path, "utf8")) as DeepReadonly<T>);
    },
    listDirCached(dir, o = {}) {
      const suffix = o.suffix ?? "";
      const key = `dir\0${suffix}\0${dir}`;
      let names: string[];
      let signature: string;
      try {
        names = fs.readdirSync(dir).filter((n) => n.endsWith(suffix)).sort();
        const parts: string[] = [];
        for (const name of names) {
          try {
            const s = fs.lstatSync(join(dir, name), { bigint: true });
            parts.push(`${name}:${s.size}:${s.mtimeNs}`);
          } catch {
            // 掃到一半被刪，當作沒有它。
          }
        }
        signature = parts.join("\n");
      } catch (err) {
        drop(key);
        throw err;
      }
      const found = hit(key, signature);
      if (found !== undefined) return found.value as DirListing;
      const listing: DirListing = Object.freeze({ names: Object.freeze(names), signature });
      put(key, { signature, value: listing, size: 0 });
      return listing;
    },
    clearFsCache() {
      entries.clear();
      total = 0;
    },
  };
}

const shared = createFsCache();
export const readTextCached = shared.readTextCached;
export const readBytesCached = shared.readBytesCached;
export const readJsonCached = shared.readJsonCached;
export const listDirCached = shared.listDirCached;
export const clearFsCache = shared.clearFsCache;
