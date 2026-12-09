import { useEffect, useState } from "react";
import type { StandingRuns } from "../../shared/model.ts";
import { fetchStandingRuns } from "../api.ts";

// 站內時間：整個首頁只問一次 /api/standing/runs。
// 還沒回來、讀不到都給 null。不自己開計時器：只在 now 變（poll 帶來新的）才重讀。
// cleanup 之後晚到的回應不採用。
export function useStationRuns(now: string): StandingRuns | null {
  const [held, setHeld] = useState<StandingRuns | null>(null);

  useEffect(() => {
    let alive = true;
    fetchStandingRuns().then(
      (r) => {
        if (alive) setHeld(r);
      },
      () => {
        if (alive) setHeld(null);
      },
    );
    return () => {
      alive = false;
    };
  }, [now]);

  return held;
}
