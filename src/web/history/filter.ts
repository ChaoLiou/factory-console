import type { HistoryEntry, HistoryTask, Thread } from "./threads.ts";

// 搜尋與類型篩選。純函式：不呼叫網路、不存狀態。
// 命中的任務 matched 為 true；保留但沒命中的（命中者的主單、衍生祖先）matched 為 false。

export function filterThreads(threads: Thread[], query: string, kind: string | null): Thread[] {
  const q = query.trim().toLowerCase();
  if (q === "" && kind === null) return threads;

  const numberQuery = q.replace(/^#/, "");
  const hits = (t: HistoryTask): boolean => {
    const queryOk = q === "" || t.title.toLowerCase().includes(q) || String(t.number).includes(numberQuery);
    const kindOk = kind === null || t.kind_labels.includes(kind);
    return queryOk && kindOk;
  };

  const out: Thread[] = [];
  for (const thread of threads) {
    const { entries } = thread;
    // entries 是先序，depth 是衍生的層數：往前找最近一張少一層的就是它的來源。
    const parentIndex = entries.map((e, i) => {
      if (e.depth === 0) return -1;
      for (let j = i - 1; j >= 0; j--) if (entries[j]!.depth === e.depth - 1) return j;
      return -1;
    });

    const keep = new Set<number>();
    entries.forEach((e, i) => {
      if (!hits(e.task) && !e.children.some(hits)) return;
      for (let j = i; j !== -1 && !keep.has(j); j = parentIndex[j]!) keep.add(j);
    });
    if (keep.size === 0) continue;

    const kept: HistoryEntry[] = [];
    entries.forEach((e, i) => {
      if (!keep.has(i)) return;
      kept.push({
        ...e,
        task: { ...e.task, matched: hits(e.task) },
        children: e.children.filter(hits).map((c) => ({ ...c, matched: true })),
      });
    });
    out.push({ ...thread, entries: kept });
  }
  return out;
}
