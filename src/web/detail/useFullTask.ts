import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Task } from "../../shared/model.ts";

export interface FullTask {
  task: Task | undefined;
  state: "ready" | "loading" | "failed";
  // failed 時是回應文字或例外訊息的原文，其餘是 null。
  reason: string | null;
  retry: () => void;
}

const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

// 精簡版（slim）的任務換成完整版：向 /api/tasks/:n 讀一次。
// 不是精簡版就原樣回傳，不發請求。讀過的記在這個 hook 裡，同一次打開期間 poll 換了新的精簡版也不重讀。
// 離開那一筆就中止進行中的請求。
export function useFullTask(task: Task | undefined): FullTask {
  const cache = useRef(new Map<number, Task>());
  const [, bump] = useState(0);
  const [failure, setFailure] = useState<{ number: number; reason: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const number = task?.number;
  const needs = task?.slim === true && number !== undefined && !cache.current.has(number);

  useEffect(() => {
    if (!needs || number === undefined) return;
    const ctl = new AbortController();
    void (async () => {
      try {
        const res = await fetch(`/api/tasks/${number}`, { signal: ctl.signal });
        if (!res.ok) {
          const text = await res.text();
          if (!ctl.signal.aborted) setFailure({ number, reason: text === "" ? `${res.status}` : text });
          return;
        }
        const full = (await res.json()) as Task;
        if (ctl.signal.aborted) return;
        cache.current.set(number, full);
        setFailure(null);
        bump((n) => n + 1);
      } catch (e) {
        if (!ctl.signal.aborted) setFailure({ number, reason: errorText(e) });
      }
    })();
    return () => ctl.abort();
  }, [needs, number, attempt]);

  const retry = useCallback(() => {
    setFailure(null);
    setAttempt((n) => n + 1);
  }, []);

  const full = task === undefined ? undefined : cache.current.get(task.number);
  // 只換 line、body、label_events、cached_at；其餘用清單裡最新的。換完就不是精簡版。
  const merged = useMemo(() => {
    if (task === undefined || task.slim !== true || full === undefined) return undefined;
    const { slim: _slim, cached_at: _cached, ...rest } = task;
    return { ...rest, line: full.line, body: full.body, label_events: full.label_events, ...(full.cached_at === undefined ? {} : { cached_at: full.cached_at }) } as Task;
  }, [task, full]);

  if (task === undefined || task.slim !== true) return { task, state: "ready", reason: null, retry };
  if (merged !== undefined) return { task: merged, state: "ready", reason: null, retry };
  if (failure !== null && failure.number === task.number) return { task, state: "failed", reason: failure.reason, retry };
  return { task, state: "loading", reason: null, retry };
}
