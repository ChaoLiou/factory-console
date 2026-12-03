import type { PullNote, PullRequest } from "../../shared/model.ts";
import type { PullInfo } from "../source/types.ts";

const CLOSING_RE = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s*:?\s+#(\d+)(?!\d)/gi;

// 先查分支 task/<編號>，對不到再查關閉語法。對到幾個就回幾個。
export function matchPulls(taskNumber: number, pulls: PullInfo[]): PullInfo[] {
  const byBranch = pulls.filter((p) => p.branch === `task/${taskNumber}`);
  if (byBranch.length > 0) return byBranch;
  return pulls.filter((p) => {
    for (const m of p.body.matchAll(CLOSING_RE)) {
      if (Number(m[1]) === taskNumber) return true;
    }
    return false;
  });
}

function notesOf(pull: PullInfo, title: string): PullNote[] {
  const re = new RegExp(`^${title} — ([0-9a-f]{7,40})(?![0-9a-f])`, "i");
  const out: { note: PullNote; time: number; index: number }[] = [];
  pull.comments.forEach((c, index) => {
    const first = c.body.split(/\r?\n/, 1)[0] ?? "";
    const m = re.exec(first);
    if (m) out.push({ note: { body: c.body, at: c.at, commit: m[1] as string }, time: Date.parse(c.at), index });
  });
  // 時間晚的在後面；時間一樣就照原本的順序。
  out.sort((a, b) => a.time - b.time || a.index - b.index);
  return out.map((x) => x.note);
}

function matchesHead(note: PullNote, head: string): boolean {
  return head.toLowerCase().startsWith(note.commit.toLowerCase());
}

export function toPullRequest(pull: PullInfo): PullRequest {
  const evidenceNotes = notesOf(pull, "## 證據");
  const riskNotes = notesOf(pull, "## 風險說明");
  // 有對得上 head 的就用它，不然給最新的一則，讓畫面標舊的。
  const valid = evidenceNotes.filter((n) => matchesHead(n, pull.head_sha));
  const evidence = valid.at(-1) ?? evidenceNotes.at(-1) ?? null;
  return {
    number: pull.number,
    branch: pull.branch,
    state: pull.state,
    ci: pull.ci,
    head_sha: pull.head_sha,
    risk_note: riskNotes.at(-1) ?? null,
    evidence,
    evidence_valid: valid.length > 0,
  };
}
