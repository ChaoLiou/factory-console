import type { ReactNode } from "react";
import type { PullRequest } from "../../shared/model.ts";
import { SendStatus, useSend } from "./common.tsx";

// B3 判定有算數的證據、PR 還開著，才顯示合併按鈕。server 送出前再判一次。
export const canMerge = (pull: PullRequest): boolean => pull.state === "open" && pull.evidence_valid;

export function Merge({ pull, onDone }: { pull: PullRequest; onDone?: () => void }): ReactNode {
  const { pending, error, send } = useSend(onDone);
  if (!canMerge(pull)) return null;
  return (
    <div className="merge">
      <button type="button" disabled={pending} onClick={() => void send(`/api/pulls/${pull.number}/merge`, { headSha: pull.head_sha })}>
        合併 PR #{pull.number}
      </button>
      <SendStatus pending={pending} error={error} />
    </div>
  );
}
