import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

export type Source = "github" | "seed";

export interface Config {
  repo: string;
  local_path: string;
  port: number;
  source: Source;
  // 預覽讀慢一點用。只在 seed 模式生效，github 模式一律是 0。
  seed_delay_ms: number;
  // 區網模式。只有明確開才開；seed 模式一律關。
  lan: boolean;
  // 區網模式要不要配對。只有 lan 開、非 seed、且明確關才是 false；其他一律 true。
  lan_pairing: boolean;
  // 工廠的工人留言用的帳號。沒寫就問 gh。
  account?: string;
}

export interface RawConfig {
  account?: string;
  repo?: string;
  local_path?: string;
  port?: number;
  source?: string;
  lan?: unknown;
  lan_pairing?: unknown;
}

const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

// 不是非負整數就當沒設。
function parseDelay(v: string | undefined): number {
  return v !== undefined && /^\d+$/.test(v) ? Number(v) : 0;
}

export function findFactoryRoot(from: string): string | undefined {
  let dir = resolve(from);
  for (;;) {
    if (existsSync(join(dir, ".factory", "manifest.json"))) return dir;
    const up = dirname(dir);
    if (up === dir) return undefined;
    dir = up;
  }
}

function repoFromOrigin(localPath: string): string | undefined {
  let url: string;
  try {
    url = execFileSync("git", ["-C", localPath, "remote", "get-url", "origin"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return undefined;
  }
  const m = /github\.com[:/]([^/]+)\/(.+?)(?:\.git)?\/?$/.exec(url);
  return m ? `${m[1]}/${m[2]}` : undefined;
}

export function loadConfig(opts: {
  root: string;
  env: Record<string, string | undefined>;
  raw: RawConfig;
}): Config {
  const { root, env, raw } = opts;

  let source: Source;
  if (raw.source === undefined) source = "github";
  else if (raw.source === "github" || raw.source === "seed") source = raw.source;
  else throw new Error(`設定的 source 只能是 github 或 seed，拿到 ${String(raw.source)}`);
  if (env.CONSOLE_SOURCE === "seed") source = "seed";

  const localPath = raw.local_path ?? findFactoryRoot(root) ?? root;

  const repo = raw.repo ?? repoFromOrigin(localPath);
  if (!repo) {
    throw new Error(`設定沒有 repo，而且從 ${localPath} 的 origin 推不出來。不猜，請在 console.config.json 寫 repo。`);
  }
  if (!REPO_RE.test(repo)) throw new Error(`設定的 repo 必須是 <owner>/<name>，拿到 ${repo}`);

  const lan = source !== "seed" && (env.CONSOLE_LAN === "1" || raw.lan === true);
  const pairingOff = env.CONSOLE_LAN_PAIRING === "0" || raw.lan_pairing === false;

  return {
    repo,
    local_path: localPath,
    port: raw.port ?? 4870,
    source,
    seed_delay_ms: source === "seed" ? parseDelay(env.CONSOLE_SEED_DELAY_MS) : 0,
    lan,
    lan_pairing: !(lan && pairingOff),
    ...(raw.account ? { account: raw.account } : {}),
  };
}

export function readConfigFile(root: string): RawConfig {
  const path = join(root, "console.config.json");
  if (!existsSync(path)) return {};
  return JSON.parse(readFileSync(path, "utf8")) as RawConfig;
}
