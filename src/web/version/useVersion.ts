import { useEffect, useState } from "react";
import type { VersionInfo } from "../../shared/model.ts";
import { fetchVersion } from "./api.ts";

export interface VersionState {
  // 這個分頁第一次讀到的那一版，之後不變。
  loaded: VersionInfo | null;
  // 最近一次讀到的。
  current: VersionInfo | null;
}

// 兩邊都有 commit 而且不同，才是新版本。任一邊 null 不判。
export function hasNewVersion(s: VersionState): boolean {
  return s.loaded?.commit != null && s.current?.commit != null && s.loaded.commit !== s.current.commit;
}

// active 時讀一次，之後 tick 每變一次再讀一次。沒有自己的計時器。讀失敗不動上一次的結果。
export function useVersion(active: boolean, tick: unknown, fetcher: typeof fetchVersion = fetchVersion): VersionState {
  const [state, setState] = useState<VersionState>({ loaded: null, current: null });
  useEffect(() => {
    if (!active) return;
    const ctl = new AbortController();
    void fetcher({ signal: ctl.signal }).then((v) => {
      if (ctl.signal.aborted || v === null) return;
      setState((prev) => ({ loaded: prev.loaded ?? v, current: v }));
    });
    return () => ctl.abort();
  }, [active, tick, fetcher]);
  return state;
}
