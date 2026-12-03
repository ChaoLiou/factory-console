import { useState } from "react";
import type { SpecFeature } from "../../shared/model.ts";
import { sendAction } from "../api.ts";

export const GATES = ["requirements", "design", "tasks"] as const;
export type Gate = (typeof GATES)[number];
export type GateState = { generated: boolean; approved: boolean };

// 讀 spec.json 的三道。讀不懂就是 null。
export function gateStates(feature: SpecFeature): Record<Gate, GateState> | null {
  try {
    const a = (JSON.parse(feature.spec_json.content) as { approvals?: Record<string, Partial<GateState>> }).approvals;
    if (!a) return null;
    const out = {} as Record<Gate, GateState>;
    for (const g of GATES) {
      const s = a[g];
      if (!s) return null;
      out[g] = { generated: s.generated === true, approved: s.approved === true };
    }
    return out;
  } catch {
    return null;
  }
}

// 該顯示按鈕的那一道：generated 為 true、approved 為 false，而且前一道 approved 為 true。
export function approvableGate(feature: SpecFeature): Gate | null {
  const s = gateStates(feature);
  if (!s) return null;
  for (const [i, g] of GATES.entries()) {
    const prev = GATES[i - 1];
    if (s[g].generated && !s[g].approved && (!prev || s[prev].approved)) return g;
  }
  return null;
}

export function ApprovalBar({ feature, onDone }: { feature: SpecFeature; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const gate = approvableGate(feature);
  if (!gate) return null;

  // 全文就在 feature 裡。沒有就是載入失敗，不給按鈕。
  const doc = feature.files[`${gate}.md`];
  if (!doc) {
    return (
      <section>
        <h3>{gate}</h3>
        <p role="alert">全文載入失敗，所以不顯示核准與退回</p>
      </section>
    );
  }

  const send = async (action: "approve" | "return") => {
    setError(null);
    const body = action === "approve" ? { gate, sha: feature.spec_json.sha } : { gate, sha: feature.spec_json.sha, reason };
    const r = await sendAction(`/api/specs/${encodeURIComponent(feature.name)}/${action}`, body, { onPending: setPending });
    if (r.ok) onDone();
    else setError(r.error);
  };

  return (
    <section>
      <h3>{gate}：等廠主判斷</h3>
      {/* 純文字。不開 HTML。 */}
      <pre>{doc.content}</pre>
      {feature.issue !== null && (
        <label>
          退回原因
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
      )}
      <button type="button" disabled={pending} onClick={() => void send("approve")}>
        核准
      </button>
      {feature.issue !== null && (
        <button type="button" disabled={pending || reason.trim() === ""} onClick={() => void send("return")}>
          退回
        </button>
      )}
      {pending && <p>送出中</p>}
      {error !== null && <p role="alert">{error}</p>}
    </section>
  );
}
