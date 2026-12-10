// B-A 分支判定：任務編號 n 的 spec/<n> 分支是不存在、已合併，還是未合併。
// 只收一個 request 函式。owner 與 repo 由呼叫端綁好（見 github.ts 的 get、writer.ts 的 ctx.request）。

export type SpecBranchRequest = (
  route: string,
  params?: Record<string, unknown>,
) => Promise<{ data: unknown }>;

export type SpecBranchState =
  | { kind: "absent"; defaultBranch: string; defaultSha: string }
  | { kind: "merged"; defaultBranch: string; defaultSha: string; sha: string }
  | { kind: "unmerged"; defaultBranch: string; defaultSha: string; sha: string };

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function isNotFound(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { status?: number }).status === 404;
}

const SPEC_BRANCH = /^spec\/(\d+)$/;

export function isSpecBranchName(name: string): number | null {
  const m = SPEC_BRANCH.exec(name);
  return m ? Number(m[1]) : null;
}

// 404 只在 spec/<n> 那一步算 absent。其餘的錯誤一律丟出去。
export async function locateSpecBranch(request: SpecBranchRequest, issue: number): Promise<SpecBranchState> {
  const repo = (await request("GET /repos/{owner}/{repo}", {})).data as Json;
  const defaultBranch = String(repo.default_branch ?? "");
  if (!defaultBranch) throw new Error("讀不到這個 repo 的預設分支");

  const def = (await request(`GET /repos/{owner}/{repo}/branches/${defaultBranch}`, {})).data as Json;
  const defaultSha = String(def.commit?.sha ?? "");
  if (!defaultSha) throw new Error(`讀不到預設分支 ${defaultBranch} 的 head`);

  const name = `spec/${issue}`;
  let branch: Json;
  try {
    branch = (await request(`GET /repos/{owner}/{repo}/branches/${name}`, {})).data as Json;
  } catch (e) {
    if (isNotFound(e)) return { kind: "absent", defaultBranch, defaultSha };
    throw e;
  }
  const sha = String(branch.commit?.sha ?? "");
  if (!sha) throw new Error(`讀不到分支 ${name} 的 head`);

  const cmp = (
    await request("GET /repos/{owner}/{repo}/compare/{basehead}", { basehead: `${defaultBranch}...${name}` })
  ).data as Json;
  if (typeof cmp.ahead_by !== "number") throw new Error(`讀不到 ${defaultBranch}...${name} 的 ahead_by`);

  return { kind: cmp.ahead_by === 0 ? "merged" : "unmerged", defaultBranch, defaultSha, sha };
}
