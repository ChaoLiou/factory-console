import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { DiskSnapshot, DiskStore } from "./types.ts";

// 磁碟存放。只認識一份可序列化的快取形狀與一個檔案路徑。
// 不匯入日誌、不含權杖與標頭與 ETag。內容只來自 GitHub 的回應資料。
// 型別在 types.ts，這裡轉出去，舊的匯入照舊。
export type { DiskSnapshot, DiskStore };

export function cachePath(home: string, owner: string, repo: string): string {
  return join(home, ".local", "share", "factory-console", "cache", `${owner}__${repo}.json`);
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function valid(raw: unknown, repo: string, now: number): raw is DiskSnapshot {
  if (!isObject(raw) || raw.version !== 1 || raw.repo !== repo) return false;
  const { tasks, pulls, blobs } = raw;
  if (!isObject(tasks) || !isObject(pulls) || !isObject(blobs)) return false;
  for (const t of Object.values(tasks)) {
    if (!isObject(t) || typeof t.at !== "number" || t.at > now) return false;
    if (!Array.isArray(t.timeline) || !isObject(t.relations)) return false;
    if (!Array.isArray(t.relations.sub_issues)) return false;
  }
  for (const p of Object.values(pulls)) {
    if (!isObject(p) || typeof p.updated_at !== "string") return false;
    if (typeof p.at !== "number" || p.at > now || !isObject(p.value)) return false;
  }
  return Object.values(blobs).every((b) => typeof b === "string");
}

export function createDiskStore(opts: { file: string; repo: string; now?: () => number }): DiskStore {
  const { file, repo } = opts;
  const now = opts.now ?? Date.now;
  return {
    repo,
    async load() {
      try {
        const raw: unknown = JSON.parse(await readFile(file, "utf8"));
        return valid(raw, repo, now()) ? raw : undefined;
      } catch {
        return undefined;
      }
    },

    async save(snapshot) {
      await mkdir(dirname(file), { recursive: true, mode: 0o700 });
      const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
      await writeFile(tmp, JSON.stringify(snapshot), { mode: 0o600 });
      await rename(tmp, file);
    },
  };
}
