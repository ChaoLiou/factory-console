import { useEffect, useState } from "react";
import type { WhereRange, WhereResponse } from "../../../shared/model.ts";
import { fetchWhere } from "./api.ts";

export interface WhereState {
  // 最後一次讀到的結果。從沒讀到過是 null。
  where: WhereResponse | null;
  // 最近一次讀失敗了：where 是上一次的（或 null）。
  stale: boolean;
  // 手上的數字是別的範圍的，新的還沒回來。
  updating: boolean;
}

// 第三區的資料。active 時讀一次，tick 變就再讀；range 變也立即讀，並中止還在飛的那一次。
// 沒有自己的計時器。失敗不清掉上一次的結果。
export function useWhere(active: boolean, tick: unknown, range: WhereRange, fetcher: typeof fetchWhere = fetchWhere): WhereState {
  const [state, setState] = useState<{ where: WhereResponse | null; stale: boolean }>({ where: null, stale: false });
  useEffect(() => {
    if (!active) return;
    const ctl = new AbortController();
    void fetcher(range, { signal: ctl.signal }).then((w) => {
      if (ctl.signal.aborted) return;
      setState((prev) => (w === null ? { where: prev.where, stale: true } : { where: w, stale: false }));
    });
    return () => ctl.abort();
  }, [active, tick, range, fetcher]);
  return { ...state, updating: state.where !== null && state.where.range !== range };
}
