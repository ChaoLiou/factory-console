// 送得出去的 GitHub 事件，全部在這裡，一共七個。表外的不送。
// 沒有一個收陣列。簽名裡沒有 repo，repo 綁在 EventContext 裡。
import type { EventResult } from "../../shared/model.ts";
import { matchPulls, toPullRequest } from "../line/pull.ts";
import type { EventContext } from "./context.ts";
import { locateSpecBranch } from "../source/spec-branch.ts";
import { failure,KIND_LABELS, STALE, STATUS_LABELS, swapLabel, type SwapArgs } from "./labels.ts";

type Data = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const urlOf = (data: unknown, path: (d: Data) => unknown): EventResult => {
  const u = path((data ?? {}) as Data);
  return typeof u === "string" ? { ok: true, url: u } : { ok: true };
};

// 1. 開任務：建 issue，不帶標籤。
export async function createTask(ctx: EventContext, a: { title: string; body: string }): Promise<EventResult> {
  try {
    const { data } = await ctx.request("POST /repos/{owner}/{repo}/issues", { title: a.title, body: a.body });
    return urlOf(data, (d) => d.html_url);
  } catch (e) {
    return failure(e);
  }
}

// 2. 換狀態標籤
export function swapStatusLabel(ctx: EventContext, a: SwapArgs & { remove: string }): Promise<EventResult> {
  return swapLabel(ctx, STATUS_LABELS, a);
}

// 3. 換類型標籤
export function swapKindLabel(ctx: EventContext, a: SwapArgs): Promise<EventResult> {
  return swapLabel(ctx, KIND_LABELS, a);
}

// 4. 留言
export async function postComment(ctx: EventContext, a: { issue: number; body: string }): Promise<EventResult> {
  try {
    const { data } = await ctx.request("POST /repos/{owner}/{repo}/issues/{issue_number}/comments", {
      issue_number: a.issue,
      body: a.body,
    });
    return urlOf(data, (d) => d.html_url);
  } catch (e) {
    return failure(e);
  }
}

// 只收 specs/<feature>/ 底下四種檔。<feature> 的規則同 .factory/push-spec.sh。
const SPEC_PATH = /^specs\/[A-Za-z0-9][A-Za-z0-9._-]*\/(spec\.json|requirements\.md|design\.md|tasks\.md)$/;

// 5. commit 一個檔案：路徑受限、落在 spec/<issue>、帶 sha。送出前重讀分支上的檔，sha 變了就不送。
// 寫的落點永遠是 spec/<issue>，沒有任何一條路徑把 branch 設成預設分支。
// ref 只是呼叫端讀到的那一版在哪條分支，不參與落點的判斷；不一致時第 6 步的 sha 比對會擋下。
export async function commitFile(
  ctx: EventContext,
  a: { path: string; content: string; sha: string; message: string; issue: number; ref?: string },
): Promise<EventResult> {
  if (!SPEC_PATH.test(a.path)) {
    return { ok: false, error: `不允許的路徑：${a.path}。只收 specs/<feature>/ 底下的 spec.json、requirements.md、design.md、tasks.md` };
  }
  if (typeof a.issue !== "number" || !Number.isInteger(a.issue) || a.issue <= 0) {
    return { ok: false, error: "找不到來源任務編號，不送" };
  }
  try {
    const state = await locateSpecBranch(ctx.request, a.issue);
    if (state.kind === "merged") return { ok: false, error: "規格已合併進預設分支，不從這裡改" };
    const specBranch = `spec/${a.issue}`;
    if (state.kind === "absent") {
      await ctx.request("POST /repos/{owner}/{repo}/git/refs", { ref: `refs/heads/${specBranch}`, sha: state.defaultSha });
    }
    const now = (await ctx.request("GET /repos/{owner}/{repo}/contents/{path}", { path: a.path, ref: specBranch })).data as Data;
    if (now.sha !== a.sha) return { ok: false, error: STALE };
    const { data } = await ctx.request("PUT /repos/{owner}/{repo}/contents/{path}", {
      path: a.path,
      message: a.message,
      content: Buffer.from(a.content, "utf8").toString("base64"),
      sha: a.sha,
      branch: specBranch,
    });
    return urlOf(data, (d) => d.commit?.html_url);
  } catch (e) {
    return failure(e);
  }
}

// 6. 送 PR review：event 固定是 COMMENT。
export async function submitReview(ctx: EventContext, a: { pull: number; body: string }): Promise<EventResult> {
  try {
    const { data } = await ctx.request("POST /repos/{owner}/{repo}/pulls/{pull_number}/reviews", {
      pull_number: a.pull,
      body: a.body,
      event: "COMMENT",
    });
    return urlOf(data, (d) => d.html_url);
  } catch (e) {
    return failure(e);
  }
}

const REVIEWED: readonly string[] = ["fac-review-clean", "fac-review-flagged", "fac-evidence"];
const NO_CI = "沒有 CI";

// 7. 合併 PR：重讀、重算證據、查審查與 CI、帶 head sha。
export async function mergePull(ctx: EventContext, a: { pull: number; headSha: string }): Promise<EventResult> {
  try {
    const pull = await ctx.reader.getPull(a.pull);
    if (!pull) return { ok: false, error: `找不到 PR #${a.pull}` };
    if (pull.head_sha !== a.headSha) return { ok: false, error: STALE };
    // 證據算不算數用 B3 的規則，不重寫一份。
    if (!toPullRequest(pull, ctx.account).evidence_valid) return { ok: false, error: "這個 PR 現在沒有算數的證據" };
    // 審查做過了：對應任務的狀態標籤。fac-evidence 是審查之後的狀態，也算。
    const tasks = (await ctx.reader.listTasks()).filter((t) => matchPulls(t.number, [pull]).length > 0);
    if (tasks.length !== 1) return { ok: false, error: `找不到這個 PR 對應的任務（對到 ${tasks.length} 筆）` };
    const status = (tasks[0] as { labels: string[] }).labels.filter((l) => STATUS_LABELS.includes(l));
    if (!status.some((l) => REVIEWED.includes(l))) {
      return { ok: false, error: "這個 PR 的任務還沒有審查（狀態標籤要是 fac-review-clean 或 fac-review-flagged）" };
    }
    if (pull.ci === "failure") return { ok: false, error: "這個 PR 的 CI 是紅的" };
    const { data } = await ctx.request("PUT /repos/{owner}/{repo}/pulls/{pull_number}/merge", {
      pull_number: a.pull,
      sha: a.headSha,
    });
    const done = urlOf(data, () => undefined);
    return pull.ci === "none" && done.ok ? { ...done, note: NO_CI } : done;
  } catch (e) {
    return failure(e);
  }
}
