import { execFileSync } from "node:child_process";

// 唯讀 git log：路徑只有 .factory/factory.json，只取 sha 與時間，不取訊息。
// 失敗回 null，不丟錯。

export interface FactoryCommit {
  sha: string;
  at: number; // 毫秒
}

export type RunGit = (args: string[]) => string;

const defaultRun: RunGit = (args) =>
  execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 10_000 });

export function readFactoryCommits(
  repoPath: string,
  fromMs: number,
  toMs: number,
  run: RunGit = defaultRun,
): FactoryCommit[] | null {
  let out: string;
  try {
    out = run([
      "-C",
      repoPath,
      "log",
      `--since=${new Date(fromMs).toISOString()}`,
      `--until=${new Date(toMs).toISOString()}`,
      "--format=%H %cI",
      "--",
      ".factory/factory.json",
    ]);
  } catch {
    return null;
  }
  const commits: FactoryCommit[] = [];
  for (const line of out.split("\n")) {
    const m = /^([0-9a-f]{7,64}) (\S+)$/.exec(line.trim());
    if (m === null) continue;
    const at = Date.parse(m[2]!);
    if (Number.isNaN(at) || at < fromMs || at >= toMs) continue;
    commits.push({ sha: m[1]!, at });
  }
  return commits;
}
