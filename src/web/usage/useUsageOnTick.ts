import { useEffect, useState } from "react";
import type { UsageResponse } from "../../shared/model.ts";
import { fetchUsage } from "./api.ts";

export interface UsageState {
  // 最後一次讀到的結果。從沒讀到過是 null。
  usage: UsageResponse | null;
  // 最近一次讀失敗了：usage 是上一次的（或 null）。
  stale: boolean;
}

// 用量頁的資料。active 時讀一次，之後 tick 每變一次再讀一次。沒有自己的計時器。
// 失敗不清掉上一次的結果。第 4 塊（用量頁移除即時區）會連它一起刪；選單用 useUsage.ts。
export function useUsageOnTick(active: boolean, tick: unknown, fetcher: typeof fetchUsage = fetchUsage): UsageState {
  const [state, setState] = useState<UsageState>({ usage: null, stale: false });
  useEffect(() => {
    if (!active) return;
    const ctl = new AbortController();
    void fetcher({ signal: ctl.signal }).then((u) => {
      if (ctl.signal.aborted) return;
      setState((prev) => (u === null ? { usage: prev.usage, stale: true } : { usage: u, stale: false }));
    });
    return () => ctl.abort();
  }, [active, tick, fetcher]);
  return state;
}
