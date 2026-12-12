import type { Task } from "../../shared/model.ts";

// 瘦的任務（slim: true，已關掉的）換回先前讀過的完整版的 line、body、label_events。
// 其餘欄位用新的。known 沒有同編號的就照瘦的用。incoming 沒有的編號從 known 移掉。
// known 會被改：沒有 slim 的記進去，不見的移掉。
export function mergeSlim(incoming: readonly Task[], known: Map<number, Task>): Task[] {
  const seen = new Set<number>();
  const out = incoming.map((t) => {
    seen.add(t.number);
    if (t.slim !== true) {
      known.set(t.number, t);
      return t;
    }
    const old = known.get(t.number);
    // 舊版也是精簡的（/api/load 已精簡）：沒有完整版可換，照新版用，保留 slim。
    if (old === undefined || old.slim === true) return t;
    const { slim: _slim, ...rest } = t;
    return { ...rest, line: old.line, body: old.body, label_events: old.label_events };
  });
  for (const n of [...known.keys()]) if (!seen.has(n)) known.delete(n);
  return out;
}
