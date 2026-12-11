// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { HandlingCtx } from "../../shared/handling.ts";
import type { Console, GateSettings, PollResponse, Task } from "../../shared/model.ts";
import { POLL_INTERVAL_MS } from "../../shared/poll.ts";
import * as desktop from "./desktop.ts";
import { SKIPPED_KEY } from "./skipStore.ts";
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
  handling?: HandlingCtx;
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

  it("沒有設定可判時，兩種筆數全算要介入，合計等於 pendingCount", async () => {
    await mount({ homeTasks: [mk(1, "fac-evidence"), mk(2, "fac-needs-spec")] });
    expect(view.pendingByHandling).toEqual({ owner: 2, parked: 0, auto: 0 });
  });

  it("待開工不進 pendingCount、不通知；第一行拿掉之後通知一次", async () => {
    const parkedTask = { ...mk(2, "fac-needs-decision"), body: "先放著，等廠主說開始。\n內文" } as Task;
    const set = await mount({ homeTasks: [mk(1, null)] });
    await set({ homeTasks: [mk(1, null), parkedTask] });
    expect(view.pendingCount).toBe(0);
    expect(view.pendingByHandling).toEqual({ owner: 0, parked: 1, auto: 0 });
    expect(sent).toHaveLength(0);
    await set({ homeTasks: [mk(1, null), { ...parkedTask, body: "內文" } as Task] });
    expect(view.pendingByHandling).toEqual({ owner: 1, parked: 0, auto: 0 });
    expect(sent).toHaveLength(1);
    await set({ homeTasks: [mk(1, null), { ...parkedTask, body: "內文 2" } as Task] });
    expect(sent).toHaveLength(1);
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

describe("代處理", () => {
  const okSettings = {
    status: "ok",
    gates: [],
    presets: [],
    cells: { requirements: "stop", design: "auto", tasks: "stop", review: "auto", verify: "auto" },
    reviewed_label: "fac-gate-reviewed",
  } as unknown as GateSettings;
  const autoCtx: HandlingCtx = { settings: okSettings, parent: () => null };
  afterEach(() => window.localStorage.clear());
  const full = (n: number, label: string): Task =>
    ({
      ...mk(n, label),
      gate_labels: [],
      place: { box: "驗證關卡", state: "waiting", since: null },
      severity: { level: null, labels: [], conflict: false },
      line: { waiting: [], waiting_items: [{ cell: "verify" }] },
    }) as unknown as Task;
  const sentAutos = (): boolean[] => (sent as { handling: string }[][]).flat().map((g) => g.handling === "auto");

  it("代處理與要介入新到都各發一次，auto 各自帶著", async () => {
    const set = await mount({ homeTasks: [mk(1, null)], handling: autoCtx });
    await set({ homeTasks: [mk(1, null), full(2, "fac-evidence")] });
    await set({ homeTasks: [mk(1, null), full(2, "fac-evidence"), full(3, "fac-needs-decision")] });
    expect(sent).toHaveLength(2);
    expect(sentAutos()).toEqual([true, false]);
    expect(view.batch.map((g) => g.handling)).toEqual(["owner"]);
  });

  it("同一個 key 之後改成要介入不再發", async () => {
    const set = await mount({ homeTasks: [mk(1, null)], handling: autoCtx });
    await set({ homeTasks: [full(1, "fac-evidence")] });
    expect(sent).toHaveLength(1);
    await set({ handling: { settings: null, parent: () => null } });
    expect(sent).toHaveLength(1);
    expect(view.pendingByHandling).toEqual({ owner: 1, parked: 0, auto: 0 });
  });

  it("設定讀不到時不標代處理", async () => {
    const set = await mount({ homeTasks: [mk(1, null)], handling: { settings: null, parent: () => null } });
    await set({ homeTasks: [full(1, "fac-evidence")] });
    expect(sentAutos()).toEqual([false]);
  });
});

describe("跳過的紀錄", () => {
  const stored = (): unknown => JSON.parse(window.localStorage.getItem(SKIPPED_KEY) ?? "null");
  const gateOf = (n: number): string => `${n}:驗證關卡`;
  const ev = (n: number): Task => mk(n, "fac-evidence");

  afterEach(() => window.localStorage.clear());

  // 先有基準，再來第一批（任務 2）。
  async function withFirst(extra: Partial<Props> = {}): Promise<(next: Partial<Props>) => Promise<void>> {
    const set = await mount({ homeTasks: [mk(1, null)], ...extra });
    await set({ homeTasks: [mk(1, null), ev(2)] });
    return set;
  }

  it("第一次載入與第一批新到都不記", async () => {
    const set = await mount({ homeTasks: [ev(1)] });
    expect(view.skipped).toEqual([]);
    await set({ homeTasks: [ev(1), ev(2)] });
    expect(view.batch).toHaveLength(1);
    expect(view.skipped).toEqual([]);
    expect(window.localStorage.getItem(SKIPPED_KEY)).toBeNull();
  });

  it("按知道了記一次，原因「按了知道了」，時間來自 info.now", async () => {
    await withFirst();
    const b = view.batch;
    await act(async () => view.dismiss(b));
    expect(view.skipped).toHaveLength(1);
    expect(view.skipped[0]).toMatchObject({ number: 2, gate: "驗證關卡", reason: "按了知道了", at: "2026-01-01T00:00:00.000Z" });
    expect(stored()).toEqual(view.skipped);
  });

  it("同一批 dismiss 兩次只記一次；空批次不記", async () => {
    await withFirst();
    const b = view.batch;
    await act(async () => view.dismiss(b));
    await act(async () => view.dismiss(b));
    await act(async () => view.dismiss([]));
    expect(view.skipped).toHaveLength(1);
  });

  it("沒按、下一批新到：記上一批，原因「被新的取代」", async () => {
    const set = await withFirst();
    await set({ homeTasks: [mk(1, null), ev(2), ev(3)] });
    expect(view.batch.map((g) => g.key)).toEqual([gateOf(3)]);
    expect(view.skipped.map((s) => [s.number, s.reason])).toEqual([[2, "被新的取代"]]);
  });

  it("按掉之後下一批新到，不重記", async () => {
    const set = await withFirst();
    await act(async () => view.dismiss(view.batch));
    await set({ homeTasks: [mk(1, null), ev(2), ev(3)] });
    expect(view.skipped.map((s) => [s.number, s.reason])).toEqual([[2, "按了知道了"]]);
  });

  it("一批 5 筆，5 筆都在紀錄裡", async () => {
    const set = await mount({ homeTasks: [mk(1, null)] });
    await set({ homeTasks: [mk(1, null), ev(2), ev(3), ev(4), ev(5), ev(6)] });
    expect(view.batch).toHaveLength(5);
    await act(async () => view.dismiss(view.batch));
    expect(view.skipped.map((s) => s.number)).toEqual([2, 3, 4, 5, 6]);
  });

  it("連續兩批取代各記一次", async () => {
    const set = await withFirst();
    await set({ homeTasks: [mk(1, null), ev(2), ev(3)] });
    await set({ homeTasks: [mk(1, null), ev(2), ev(3), ev(4)] });
    expect(view.skipped.map((s) => [s.number, s.reason])).toEqual([
      [3, "被新的取代"],
      [2, "被新的取代"],
    ]);
  });

  it("重新掛上之後紀錄還在", async () => {
    const set = await withFirst();
    await set({ homeTasks: [mk(1, null), ev(2), ev(3)] });
    act(() => root?.unmount());
    host?.remove();
    await mount({ homeTasks: [mk(1, null)] });
    expect(view.skipped.map((s) => s.number)).toEqual([2]);
    expect(view.batch).toEqual([]);
  });

  it("localStorage 壞了不丟錯，這個分頁照樣記", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("no");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    await withFirst();
    expect(view.skipped).toEqual([]);
    await act(async () => view.dismiss(view.batch));
    expect(view.skipped).toHaveLength(1);
  });

  it("讀取失敗不記", async () => {
    await mount({ onHome: false, homeTasks: [mk(1, null)] });
    answers.push(ok([ev(2)]));
    await advance(POLL_INTERVAL_MS);
    answers.push(bad());
    await advance(POLL_INTERVAL_MS);
    expect(view.skipped).toEqual([]);
  });

  it("seed 模式的時鐘用 seed-speed 往前走", async () => {
    const set = await mount({ info: seedInfo, homeTasks: [mk(1, null)], search: "?seed-speed=60" });
    await set({ homeTasks: [mk(1, null), ev(2)] });
    await advance(1000);
    await act(async () => view.dismiss(view.batch));
    expect(view.skipped[0]?.at).toBe("2026-01-01T00:01:00.000Z");
  });
});

describe("非首頁：自己讀 /api/poll", () => {
  it("每個間隔讀一次，只打 /api/poll、GET，同時只有一個請求", async () => {
    await mount({ onHome: false, homeTasks: [mk(1, null)] });
    expect(calls).toHaveLength(0);
    answers.push(ok([mk(1, null)]));
    await advance(POLL_INTERVAL_MS);
    expect(calls).toEqual(["/api/poll"]);
    let release: (r: Response) => void = () => {};
    answers.push(() => new Promise<Response>((r) => (release = r)));
    await advance(POLL_INTERVAL_MS);
    await advance(90_000);
    expect(calls).toHaveLength(2);
    release(new Response("x", { status: 502 }));
  });

  it("第二次讀到新的：通知並設 batch；第一次的清單是基準", async () => {
    await mount({ onHome: false, homeTasks: [mk(1, null)] });
    answers.push(ok([mk(1, null)]));
    await advance(POLL_INTERVAL_MS);
    expect(sent).toHaveLength(0);
    answers.push(ok([mk(1, null), mk(2, "fac-evidence")]));
    await advance(POLL_INTERVAL_MS);
    expect(view.pendingCount).toBe(1);
    expect(view.batch.map((g) => g.key)).toEqual(["2:驗證關卡"]);
    expect(sent).toHaveLength(1);
  });

  it("讀取失敗：不通知，已有的 batch 不清掉，之後再試", async () => {
    await mount({ onHome: false, homeTasks: [mk(1, null)] });
    answers.push(ok([mk(1, "fac-evidence")]));
    await advance(POLL_INTERVAL_MS);
    expect(view.batch).toHaveLength(1);
    const b = view.batch;
    answers.push(bad());
    await advance(POLL_INTERVAL_MS);
    expect(view.batch).toBe(b);
    expect(sent).toHaveLength(1);
    answers.push(ok([mk(1, "fac-evidence")]));
    await advance(POLL_INTERVAL_MS);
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
    await advance(POLL_INTERVAL_MS);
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
