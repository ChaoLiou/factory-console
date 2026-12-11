import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { arrivals, pendingGates, type PendingGate } from "../../shared/gate-notify.ts";
import { type HandlingCtx, isParked, NO_HANDLING_CTX, taskHandling } from "../../shared/handling.ts";
import type { Console, PollResponse, Task } from "../../shared/model.ts";
import { parseSeedPollMs, parseSeedPollScript, parseSeedSpeed, POLL_INTERVAL_MS } from "../../shared/poll.ts";
import { addSkipped, type SkippedEntry, type SkipReason } from "../../shared/skipped.ts";
import { createClock } from "../poll/clock.ts";
import { mergeSlim } from "../poll/mergeSlim.ts";
import { sendDesktop } from "./desktop.ts";
import { readSkipped, writeSkipped } from "./skipStore.ts";

export interface GateWatch {
  pendingCount: number;
  // 分頁標題用：要介入與代處理各幾筆，合計等於 pendingCount。
  pendingByHandling: { owner: number; parked: number; auto: number };
  batch: PendingGate[];
  skipped: SkippedEntry[];
  dismiss: (batch: PendingGate[]) => void;
}

// 觀察者。首頁用 usePoll 的輸出（homeTasks）；非首頁自己每 10 秒讀 /api/poll，
// 結果只拿來算標題與提示，不換掉頁面的 tasks。已知集合只在這個 ref 裡，頁面重載就沒了。
export function useGateWatch(input: {
  info: Console | null;
  onHome: boolean;
  homeTasks: Task[] | null;
  search?: string;
  // /api/load 的完整版，瘦的任務換回去時的起點（mergeSlim）。
  tasks?: Task[] | null;
  // 判處理方式用的設定與關係。沒給就全當要介入。
  handling?: HandlingCtx;
}): GateWatch {
  const { info, onHome, homeTasks } = input;
  const initialRef = useRef<Task[] | null>(null);
  initialRef.current = input.tasks ?? null;
  const knownTasks = useRef<Map<number, Task> | null>(null);
  const search = input.search ?? globalThis.location?.search ?? "";
  const seed = info?.source === "seed";
  const intervalMs = seed ? parseSeedPollMs(search) : POLL_INTERVAL_MS;
  const script = seed ? parseSeedPollScript(search) : null;
  const ready = info !== null;

  const [own, setOwn] = useState<Task[] | null>(null);
  const [batch, setBatch] = useState<PendingGate[]>([]);
  const known = useRef<Set<string> | null>(null);
  const step = useRef(0);

  // 跳過的紀錄。先用 listRef 算下一份，再寫儲存，再 setState；寫儲存不放在更新函式裡（StrictMode 會呼叫兩次）。
  const [skipped, setSkipped] = useState<SkippedEntry[]>(() => readSkipped());
  const listRef = useRef<SkippedEntry[]>(skipped);
  const batchRef = useRef<PendingGate[]>([]);
  const ackedRef = useRef<PendingGate[] | null>(null);
  // 時鐘：info.now 對齊，performance.now() 往前走。不讀 Date.now()、不讀 new Date()。
  const speed = seed ? parseSeedSpeed(search) : 1;
  const clock = useMemo(() => createClock(speed), [speed]);
  const infoNow = info?.now;
  useEffect(() => {
    if (infoNow !== undefined) clock.sync(infoNow, performance.now());
  }, [clock, infoNow]);

  const record = useCallback(
    (b: readonly PendingGate[], reason: SkipReason): void => {
      const at = clock.read(performance.now()) ?? infoNow ?? "";
      const next = addSkipped(listRef.current, b, reason, at);
      listRef.current = next;
      writeSkipped(next);
      setSkipped(next);
    },
    [clock, infoNow],
  );

  const dismiss = useCallback(
    (b: PendingGate[]): void => {
      if (ackedRef.current === b || b.length === 0) return;
      ackedRef.current = b;
      record(b, "按了知道了");
    },
    [record],
  );

  useEffect(() => {
    if (onHome || !ready) return;
    let stopped = false;
    let timer: number | undefined;
    let ctl: AbortController | null = null;

    const schedule = (): void => {
      timer = window.setTimeout(() => void run(), intervalMs);
    };
    const run = async (): Promise<void> => {
      if (ctl !== null || stopped) return;
      const mine = new AbortController();
      ctl = mine;
      step.current += 1;
      try {
        const url = seed
          ? `/api/poll?step=${step.current}${script === null ? "" : `&seed-script=${encodeURIComponent(script)}`}`
          : "/api/poll";
        const res = await fetch(url, { signal: mine.signal });
        if (!res.ok) return;
        const body = (await res.json()) as Partial<PollResponse> | null;
        if (stopped || body === null || !Array.isArray(body.tasks)) return;
        knownTasks.current ??= new Map((initialRef.current ?? []).map((t) => [t.number, t]));
        setOwn(mergeSlim(body.tasks, knownTasks.current));
      } catch {
        // 讀取失敗：不通知，標題與提示照舊，下一輪再試。
      } finally {
        if (ctl === mine) ctl = null;
        if (!stopped) schedule();
      }
    };

    schedule();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      ctl?.abort();
    };
  }, [onHome, ready, seed, script, intervalMs]);

  // 首頁讀到的也記下來，離開首頁之後筆數不退回打開時的舊值。
  useEffect(() => {
    if (onHome && homeTasks !== null) setOwn(homeTasks);
  }, [onHome, homeTasks]);

  const tasks = onHome ? homeTasks : (own ?? homeTasks);
  const handlingCtx = input.handling ?? NO_HANDLING_CTX;
  const pending = useMemo(() => (tasks === null ? [] : pendingGates(tasks, handlingCtx)), [tasks, handlingCtx]);
  // 分頁標題的三個數字：要介入與代處理照關卡項目數，合計等於 pending.length；待開工不進 pending，另外照任務算。
  const pendingByHandling = useMemo(() => {
    const byNumber = new Map((tasks ?? []).map((t) => [t.number, t]));
    const out = { owner: 0, parked: 0, auto: 0 };
    for (const g of pending) {
      const t = byNumber.get(g.number);
      if (t !== undefined && taskHandling(t, handlingCtx) === "auto") out.auto += 1;
      else out.owner += 1;
    }
    for (const t of tasks ?? []) if (t.state === "open" && isParked(t)) out.parked += 1;
    return out;
  }, [tasks, pending, handlingCtx]);

  useEffect(() => {
    if (tasks === null) return;
    if (known.current === null) {
      known.current = new Set(pending.map((g) => g.key));
      return;
    }
    const fresh = arrivals(pending, known.current);
    if (fresh.length === 0) return;
    for (const g of fresh) known.current.add(g.key);
    // 上一批沒被按掉就被取代：先記上一批，才換成新的。順序不能反。
    const prev = batchRef.current;
    if (prev.length > 0 && ackedRef.current !== prev) record(prev, "被新的取代");
    batchRef.current = fresh;
    setBatch(fresh);
    sendDesktop(fresh);
  }, [tasks, pending, record]);

  return { pendingCount: pending.length, pendingByHandling, batch, skipped, dismiss };
}
