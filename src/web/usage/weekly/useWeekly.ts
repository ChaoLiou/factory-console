import { useEffect, useState } from "react";
import type { WeeklyResponse } from "../../../shared/model.ts";
import { fetchWeekly } from "./api.ts";

export interface WeeklyState {
  // 最後一次讀到的結果。從沒讀到過是 null。
  weekly: WeeklyResponse | null;
  // 最近一次讀失敗了：weekly 是上一次的（或 null）。
  stale: boolean;
}

// 每週結論的資料。active 時讀一次，tick 變就再讀。沒有自己的計時器。失敗不清掉上一次的結果。
export function useWeekly(active: boolean, tick: unknown, fetcher: typeof fetchWeekly = fetchWeekly): WeeklyState {
  const [state, setState] = useState<WeeklyState>({ weekly: null, stale: false });
  useEffect(() => {
    if (!active) return;
    const ctl = new AbortController();
    void fetcher({ signal: ctl.signal }).then((w) => {
      if (ctl.signal.aborted) return;
      setState((prev) => (w === null ? { weekly: prev.weekly, stale: true } : { weekly: w, stale: false }));
    });
    return () => ctl.abort();
  }, [active, tick, fetcher]);
  return state;
}
