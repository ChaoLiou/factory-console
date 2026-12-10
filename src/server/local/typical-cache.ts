import { realpathSync } from "node:fs";
import { STATIONS, type StandingRuns } from "../../shared/model.ts";
import { listDirCached } from "./fs-cache.ts";
import { typicalOf } from "./trace-stats.ts";
import { readTraceIndex } from "./traces.ts";

// 各站平常的記憶體快取。只在記憶體，不寫任何檔案。
// 簽名由 fs-cache 的 listDirCached 給：.json 檔的檔名、大小、mtimeNs，只用 lstat，不讀檔，也不跟符號連結。
export type Typical = StandingRuns["typical"];

export function createTypicalCache(
  traceDir: string,
  read: typeof readTraceIndex = readTraceIndex,
): { get(): Typical } {
  let last: { signature: string; typical: Typical } | null = null;

  function signatureOf(): string | null {
    try {
      return listDirCached(realpathSync(traceDir), { suffix: ".json" }).signature;
    } catch {
      return null;
    }
  }

  return {
    get() {
      const signature = signatureOf();
      // 目錄讀不到：回空物件，不快取失敗，下一次重試。
      if (signature === null) return {};
      if (last !== null && last.signature === signature) return last.typical;
      const traces = read(traceDir);
      const typical: Typical = {};
      for (const station of STATIONS) {
        const t = typicalOf(traces.rounds(station).map((r) => r.duration_ms));
        if (t !== null) typical[station] = t;
      }
      last = { signature, typical };
      return typical;
    },
  };
}
