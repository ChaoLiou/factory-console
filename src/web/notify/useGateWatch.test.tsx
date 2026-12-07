// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Console, PollResponse, Task } from "../../shared/model.ts";
import * as desktop from "./desktop.ts";
import { useGateWatch, type GateWatch } from "./useGateWatch.ts";

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

const info: Console = { repo: "o/r", has_credential: true, source: "github", now: "2026-01-01T00:00:00Z" };
const seedInfo: Console = { ...info, source: "seed" };
const mk = (n: number, label: string | null): Task =>
  ({
    number: n,
    title: `t${n}`,
    state: "open",
    status_labels: label === null ? [] : [label],
  }) as unknown as Task;

let root: Root | null = null;
let host: HTMLElement | null = null;
let view: GateWatch;
let calls: string[] = [];
let answers: (() => Promise<Response>)[] = [];
let sent: unknown[] = [];

const ok = (tasks: Task[]): (() => Promise<Response>) => async () =>
  new Response(JSON.stringify({ now: "2026-01-01T00:00:30Z", tasks, gaps: [] } satisfies PollResponse));
const bad = (): (() => Promise<Response>) => async () => new Response("x", { status: 502 });

beforeEach(() => {
  vi.useFakeTimers();
  calls = [];
  answers = [];
  sent = [];
  vi.spyOn(desktop, "sendDesktop").mockImplementation((b) => void sent.push(b));
  vi.stubGlobal("fetch", (url: string) => {
    calls.push(url);
    return (answers.shift() ?? bad())();
  });
});

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

interface Props {
  info: Console | null;
  onHome: boolean;
  homeTasks: Task[] | null;
  search: string;
}

function Probe(p: Props): ReactNode {
  view = useGateWatch(p);
  return null;
}

async function mount(p: Partial<Props> = {}): Promise<(next: Partial<Props>) => Promise<void>> {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const cur: Props = { info, onHome: true, homeTasks: null, search: "", ...p };
  await act(async () => {
    root!.render(<Probe {...cur} />);
  });
  return async (next) => {
    Object.assign(cur, next);
    await act(async () => {
      root!.render(<Probe {...cur} />);
    });
  };
}

const advance = async (ms: number): Promise<void> => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

describe("首頁：用 usePoll 的輸出", () => {
  it("沒有任務時 pendingCount 是 0、batch 是空的", async () => {
    await mount({ homeTasks: [] });
    expect(view.pendingCount).toBe(0);
    expect(view.batch).toEqual([]);
  });

  it("第一次拿到清單不通知也不設 batch，但筆數算進去", async () => {
    await mount({ homeTasks: [mk(1, "fac-evidence")] });
    expect(view.pendingCount).toBe(1);
    expect(view.batch).toEqual([]);
    expect(sent).toHaveLength(0);
  });

  it("第二次多一筆：通知一次並設 batch", async () => {
    const set = await mount({ homeTasks: [mk(1, "fac-evidence")] });
    await set({ homeTasks: [mk(1, "fac-evidence"), mk(2, "fac-needs-spec")] });
    expect(view.pendingCount).toBe(2);
    expect(view.batch.map((g) => g.key)).toEqual(["2:規格關卡"]);
    expect(sent).toHaveLength(1);
  });

  it("同一個 key 再出現不重複；離開再回到同一關卡也不重複", async () => {
    const set = await mount({ homeTasks: [mk(1, null)] });
    await set({ homeTasks: [mk(1, "fac-evidence")] });
    expect(sent).toHaveLength(1);
    await set({ homeTasks: [mk(1, null)] });
    await set({ homeTasks: [mk(1, "fac-evidence")] });
    expect(sent).toHaveLength(1);
    expect(view.pendingCount).toBe(1);
  });

  it("沒讀到新清單（homeTasks 不變）時不清掉 batch", async () => {
    const set = await mount({ homeTasks: [mk(1, null)] });
    await set({ homeTasks: [mk(1, "fac-evidence")] });
    const b = view.batch;
    await set({ search: "?x" });
    expect(view.batch).toBe(b);
  });

  it("首頁自己不發請求", async () => {
    await mount({ homeTasks: [mk(1, null)] });
    await advance(60_000);
    expect(calls).toHaveLength(0);
  });
});

describe("非首頁：自己讀 /api/poll", () => {
  it("每 30 秒讀一次，只打 /api/poll、GET，同時只有一個請求", async () => {
    await mount({ onHome: false, homeTasks: [mk(1, null)] });
    expect(calls).toHaveLength(0);
    answers.push(ok([mk(1, null)]));
    await advance(30_000);
    expect(calls).toEqual(["/api/poll"]);
    let release: (r: Response) => void = () => {};
    answers.push(() => new Promise<Response>((r) => (release = r)));
    await advance(30_000);
    await advance(90_000);
    expect(calls).toHaveLength(2);
    release(new Response("x", { status: 502 }));
  });

  it("第二次讀到新的：通知並設 batch；第一次的清單是基準", async () => {
    await mount({ onHome: false, homeTasks: [mk(1, null)] });
    answers.push(ok([mk(1, null)]));
    await advance(30_000);
    expect(sent).toHaveLength(0);
    answers.push(ok([mk(1, null), mk(2, "fac-evidence")]));
    await advance(30_000);
    expect(view.pendingCount).toBe(1);
    expect(view.batch.map((g) => g.key)).toEqual(["2:驗證關卡"]);
    expect(sent).toHaveLength(1);
  });

  it("讀取失敗：不通知，已有的 batch 不清掉，之後再試", async () => {
    await mount({ onHome: false, homeTasks: [mk(1, null)] });
    answers.push(ok([mk(1, "fac-evidence")]));
    await advance(30_000);
    expect(view.batch).toHaveLength(1);
    const b = view.batch;
    answers.push(bad());
    await advance(30_000);
    expect(view.batch).toBe(b);
    expect(sent).toHaveLength(1);
    answers.push(ok([mk(1, "fac-evidence")]));
    await advance(30_000);
    expect(calls).toHaveLength(3);
  });

  it("離開（回首頁）就中止請求並停止排程", async () => {
    const set = await mount({ onHome: false, homeTasks: [mk(1, null)] });
    let signal: AbortSignal | undefined;
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
      calls.push(url);
      signal = init?.signal ?? undefined;
      return new Promise<Response>(() => {});
    });
    await advance(30_000);
    expect(signal?.aborted).toBe(false);
    await set({ onHome: true });
    expect(signal?.aborted).toBe(true);
    await advance(120_000);
    expect(calls).toHaveLength(1);
  });

  it("seed 模式帶 step 與 seed-script，間隔讀 seed-poll-ms", async () => {
    await mount({
      info: seedInfo,
      onHome: false,
      homeTasks: [],
      search: "?seed-poll-ms=2000&seed-poll-script=change:change",
    });
    answers.push(ok([]));
    await advance(2000);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain("/api/poll?step=1");
    expect(calls[0]).toContain("seed-script=change%3Achange");
  });

  it("還沒 ready（info 是 null）不讀", async () => {
    await mount({ info: null, onHome: false, homeTasks: null });
    await advance(60_000);
    expect(calls).toHaveLength(0);
  });
});
