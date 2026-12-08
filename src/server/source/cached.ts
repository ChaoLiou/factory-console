import type {
  CacheControl,
  IssueRef,
  OnProgress,
  PullInfo,
  PullMemo,
  RawRelations,
  ReadSource,
  SpecFile,
  TimelineEvent,
} from "./types.ts";

// 規格目錄樹與預設分支的快取時間。requirements 沒給數字，這一份設計定 5 分鐘。
export const TREE_TTL_MS = 5 * 60 * 1000;

// 分類快取層。只在記憶體，沒有 fs。
// 不快取：任務清單、PR 清單、開著的任務與 PR、getDiff、listEvidence、getPull、readEvidence。
// 快取：關掉的任務的時間線與關係（編號）、關掉的 PR 的細節（編號與 updated_at）、規格檔內容（sha）、規格目錄樹（TTL）。
export function createCachedSource(inner: ReadSource, now: () => number): ReadSource & CacheControl {
  const states = new Map<number, "open" | "closed">();
  const timelines = new Map<number, { at: number; value: TimelineEvent[] }>();
  const relations = new Map<number, { at: number; value: RawRelations }>();
  const pullDetails = new Map<number, { updated_at: string; value: PullInfo }>();
  const blobs = new Map<string, string>(); // sha → 內容
  let tree: { at: number; value: SpecFile[] } | undefined;

  // refresh 的標記：下一次讀線上，成功才換掉。
  const forcedTimeline = new Set<number>();
  const forcedRelations = new Set<number>();
  const forcedPulls = new Set<number>();
  let forcedTree = false;

  const cachedAtMap = new Map<number, string | undefined>();

  const isClosed = (n: number): boolean => states.get(n) === "closed";

  async function readPerTask<T>(
    n: number,
    store: Map<number, { at: number; value: T }>,
    forced: Set<number>,
    read: () => Promise<T>,
    onHit?: (at: number) => void,
  ): Promise<T> {
    const hit = store.get(n);
    if (hit && isClosed(n) && !forced.has(n)) {
      onHit?.(hit.at);
      return hit.value;
    }
    const at = now();
    const value = await read();
    if (isClosed(n)) {
      store.set(n, { at, value });
      forced.delete(n);
    }
    return value;
  }

  function pullMemo(next?: PullMemo): PullMemo {
    return {
      async pull(number, updatedAt, state, read) {
        const cacheable = state !== "open" && updatedAt !== undefined;
        const hit = pullDetails.get(number);
        if (cacheable && hit && hit.updated_at === updatedAt && !forcedPulls.has(number)) return hit.value;
        const value = await (next ? next.pull(number, updatedAt, state, read) : read());
        if (cacheable) {
          pullDetails.set(number, { updated_at: updatedAt, value });
          forcedPulls.delete(number);
        } else {
          pullDetails.delete(number);
        }
        return value;
      },
    };
  }

  async function specTree(read: () => Promise<SpecFile[]>): Promise<SpecFile[]> {
    if (tree && !forcedTree && now() - tree.at < TREE_TTL_MS) return tree.value;
    const at = now();
    const value = await read();
    for (const f of value) blobs.set(f.sha, f.content);
    tree = { at, value };
    forcedTree = false;
    return value;
  }

  const source: ReadSource & CacheControl = {
    async listTasks(): Promise<IssueRef[]> {
      const list = await inner.listTasks();
      states.clear();
      for (const t of list) {
        states.set(t.number, t.state);
        if (t.state === "open") {
          timelines.delete(t.number);
          relations.delete(t.number);
        }
      }
      return list;
    },

    getRelations(number: number): Promise<RawRelations> {
      return readPerTask(number, relations, forcedRelations, () => inner.getRelations(number));
    },

    async getTimeline(number: number): Promise<TimelineEvent[]> {
      cachedAtMap.set(number, undefined);
      return readPerTask(
        number,
        timelines,
        forcedTimeline,
        () => inner.getTimeline(number),
        (at) => cachedAtMap.set(number, new Date(at).toISOString()),
      );
    },

    async listPulls(onProgress?: OnProgress): Promise<PullInfo[]> {
      if (!inner.listPullsLight) return inner.listPulls(onProgress);
      const out = await inner.listPullsLight(pullMemo());
      onProgress?.(out.length, out.length);
      return out;
    },

    listPullsLight: inner.listPullsLight ? (memo: PullMemo) => inner.listPullsLight!(pullMemo(memo)) : undefined,

    getPull: (number) => inner.getPull(number),
    getDiff: (number) => inner.getDiff(number),
    listEvidence: (number) => inner.listEvidence(number),
    readEvidence: (number, path) => inner.readEvidence(number, path),

    listSpecFiles(onProgress?: OnProgress): Promise<SpecFile[]> {
      return specTree(() =>
        inner.listSpecFilesLight ? inner.listSpecFilesLight(blobs) : inner.listSpecFiles(onProgress),
      );
    },

    listSpecFilesLight: inner.listSpecFilesLight
      ? (known: ReadonlyMap<string, string>) =>
          specTree(() => inner.listSpecFilesLight!(new Map([...known, ...blobs])))
      : undefined,

    refreshTask(number: number, pullNumbers: number[]): void {
      forcedTimeline.add(number);
      forcedRelations.add(number);
      for (const p of pullNumbers) forcedPulls.add(p);
      forcedTree = true;
    },

    cachedAt(number: number): string | undefined {
      return cachedAtMap.get(number);
    },
  };
  // 沒有 Light 的來源，不要多露出一個 undefined 的方法。
  if (!source.listPullsLight) delete source.listPullsLight;
  if (!source.listSpecFilesLight) delete source.listSpecFilesLight;
  return source;
}
