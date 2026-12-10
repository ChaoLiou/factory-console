import { useEffect, useState } from "react";
import type { Quota } from "../../shared/model.ts";
import { fetchQuota } from "./api.ts";

// 首頁的額度。active 時讀一次，之後 tick 每變一次（首頁每 30 秒重讀結束一次）再讀一次。
// 沒讀到就是 null，橫幅不渲染。額度拿掉之後下一次重讀，橫幅就消失。
export function useQuota(active: boolean, tick: unknown): Quota | null {
  const [quota, setQuota] = useState<Quota | null>(null);
  useEffect(() => {
    if (!active) return;
    const ctl = new AbortController();
    void fetchQuota({ signal: ctl.signal }).then((q) => {
      if (!ctl.signal.aborted) setQuota(q);
    });
    return () => ctl.abort();
  }, [active, tick]);
  return active ? quota : null;
}

// 載入失敗時問一次。不是失敗就不問。
export function useFailedQuota(failed: boolean): Quota | null {
  const [quota, setQuota] = useState<Quota | null>(null);
  useEffect(() => {
    if (!failed) return;
    const ctl = new AbortController();
    void fetchQuota({ signal: ctl.signal }).then((q) => {
      if (!ctl.signal.aborted) setQuota(q);
    });
    return () => ctl.abort();
  }, [failed]);
  return failed ? quota : null;
}
