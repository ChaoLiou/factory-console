import { useEffect, useState } from "react";
import type { UsageResponse } from "../../shared/model.ts";
import { fetchUsage } from "./api.ts";

export interface UsageState {
  // 最後一次讀到的結果。從沒讀到過是 null。
  usage: UsageResponse | null;
  // 最近一次讀失敗了：usage 是上一次的（或 null）。
  stale: boolean;
}

export const USAGE_INTERVAL_MS = 10_000;

// 選單的用量。open 變 true 立刻讀一次，之後每 10 秒；變 false 時取消還沒回來的讀取並停計時器。
// 失敗不清掉上一次的結果。
export function useUsage(open: boolean, fetcher: typeof fetchUsage = fetchUsage): UsageState {
  const [state, setState] = useState<UsageState>({ usage: null, stale: false });
  useEffect(() => {
    if (!open) return;
    let ctl = new AbortController();
    const read = (): void => {
      ctl.abort();
      ctl = new AbortController();
      const mine = ctl;
      void fetcher({ signal: mine.signal }).then((u) => {
        if (mine.signal.aborted) return;
        setState((prev) => (u === null ? { usage: prev.usage, stale: true } : { usage: u, stale: false }));
      });
    };
    read();
    const timer = setInterval(read, USAGE_INTERVAL_MS);
    return () => {
      clearInterval(timer);
      ctl.abort();
    };
  }, [open, fetcher]);
  return state;
}
