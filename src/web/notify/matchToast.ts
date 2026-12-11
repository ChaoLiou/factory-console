// 頁內提示：把一批新到的關卡與出問題，配成鈴鐺那一筆（NotificationItem）。
// 設計見 specs/toast-bell-style/design.md 6.1。純函式，不讀時鐘。
import type { PendingGate } from "../../shared/gate-notify.ts";
import type { NotificationItem } from "../../shared/notify.ts";

export interface ToastBatch {
  gates: PendingGate[]; // 這一批新到的關卡項目，同 batch
  problems: number[]; // 這一批新進異常框的任務編號
}

// 結果照 items 的順序（新的在前）。一個候選只配一次；配不到的不列。
export function matchToast(batch: ToastBatch, items: readonly NotificationItem[]): NotificationItem[] {
  // 每一項要的 (編號, 種類)，各自記一個數量。
  const want = new Map<string, number>();
  const add = (number: number, kind: string): void => {
    const k = `${number}:${kind}`;
    want.set(k, (want.get(k) ?? 0) + 1);
  };
  for (const g of batch.gates) add(g.number, g.gate === "待補充" ? "info" : "decision");
  for (const n of batch.problems) add(n, "problem");
  if (want.size === 0) return [];

  const out: NotificationItem[] = [];
  for (const it of items) {
    if (it.handled !== null) continue;
    const k = `${it.number}:${it.kind}`;
    const left = want.get(k) ?? 0;
    if (left === 0) continue;
    want.set(k, left - 1);
    out.push(it);
  }
  return out;
}
