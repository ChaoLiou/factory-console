import { realpathSync } from "node:fs";
import { basename, join } from "node:path";
import type { Hono } from "hono";
import type { VersionInfo } from "../../shared/model.ts";
import type { Source } from "../config.ts";
import { readJsonCached } from "../local/fs-cache.ts";

export interface VersionRouteOptions {
  source: Source;
  repo: string;
  // seed/ 所在的目錄。seed 模式從這裡讀 version.json。
  seedDir?: string;
  // 環境變數與工作目錄。測試注入；沒給就用 process 的。
  env?: Record<string, string | undefined>;
  cwd?: () => string;
  // 讀那個 commit 的 committer 時間（ISO）。由 main.ts 在 github 模式注入；沒給或丟錯就讀不到。
  fetchCommitTime?: (commit: string) => Promise<string>;
}

const COMMIT_RE = /^[0-9a-f]{40}$/;

// 服務啟動時讀一次：CONSOLE_COMMIT，沒有就取 cwd 實際路徑（經過 current 符號連結）的最後一段。
export function resolveCommit(env: Record<string, string | undefined>, cwd: () => string): string | null {
  const fromEnv = env["CONSOLE_COMMIT"];
  if (fromEnv !== undefined && COMMIT_RE.test(fromEnv)) return fromEnv;
  try {
    const last = basename(realpathSync(cwd()));
    return COMMIT_RE.test(last) ? last : null;
  } catch {
    return null;
  }
}

const NONE: VersionInfo = { commit: null };

function readSeed(seedDir: string | undefined, which: "old" | "new"): VersionInfo {
  if (!seedDir) return NONE;
  try {
    const raw = readJsonCached<Record<string, VersionInfo>>(join(seedDir, "version.json"));
    return (raw[which] as VersionInfo | undefined) ?? NONE;
  } catch {
    return NONE;
  }
}

// 唯讀。github 模式 merged_at 讀成功才存記憶體，失敗不快取，下一次請求再試。
export function registerVersionRoutes(app: Hono, opts: VersionRouteOptions): void {
  let commit: string | null | undefined;
  let cached: VersionInfo | undefined;
  // ?seed-version=newer：第一次回舊版，之後回新版。
  let newerCalls = 0;

  app.get("/api/version", async (c) => {
    c.header("Cache-Control", "no-store");

    if (opts.source === "seed") {
      const mode = c.req.query("seed-version");
      if (mode === "none") return c.json(NONE);
      if (mode === "newer") {
        newerCalls += 1;
        return c.json(readSeed(opts.seedDir, newerCalls === 1 ? "old" : "new"));
      }
      return c.json(readSeed(opts.seedDir, "old"));
    }

    if (cached) return c.json(cached);
    if (commit === undefined) commit = resolveCommit(opts.env ?? process.env, opts.cwd ?? (() => process.cwd()));
    if (commit === null || !opts.fetchCommitTime) return c.json(NONE);
    try {
      const merged_at = await opts.fetchCommitTime(commit);
      if (Number.isNaN(Date.parse(merged_at))) return c.json(NONE);
      cached = { commit, merged_at, url: `https://github.com/${opts.repo}/commit/${commit}` };
      return c.json(cached);
    } catch {
      return c.json(NONE);
    }
  });
}
