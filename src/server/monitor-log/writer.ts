import { appendFileSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { readTextCached } from "../local/fs-cache.ts";
import type { MonitorLogLine } from "./record.ts";

export interface MonitorLogWriter {
  write(line: MonitorLogLine): void;
}

const DAY_MS = 86_400_000;

// 寫入與清理失敗都吞掉，不改變回應。標準錯誤只印一行固定的字，同一個 process 只印一次。
export function createMonitorLogWriter(o: {
  file: string;
  retentionDays: number;
  now: () => number;
}): MonitorLogWriter {
  let lastPrune: number | undefined;
  let warned = false;

  function warn(): void {
    if (warned) return;
    warned = true;
    process.stderr.write("日誌寫不進去，這一輪不再提醒\n");
  }

  // 只看時間。不合格的行保留，由讀的一側決定。
  function prune(now: number): void {
    const cutoff = now - o.retentionDays * DAY_MS;
    let text: string;
    try {
      text = readTextCached(o.file);
    } catch {
      return;
    }
    const kept = text.split("\n").filter((l) => {
      if (l === "") return false;
      try {
        const t = Date.parse((JSON.parse(l) as { t?: unknown }).t as string);
        return Number.isNaN(t) || t >= cutoff;
      } catch {
        return true;
      }
    });
    const tmp = `${o.file}.tmp`;
    writeFileSync(tmp, kept.map((l) => `${l}\n`).join(""));
    renameSync(tmp, o.file);
  }

  return {
    write(line) {
      try {
        mkdirSync(dirname(o.file), { recursive: true });
        const now = o.now();
        if (lastPrune === undefined || now - lastPrune > DAY_MS) {
          lastPrune = now;
          try {
            prune(now);
          } catch {
            // 清理失敗照常附加，下一個 24 小時再試。
          }
        }
        appendFileSync(o.file, `${JSON.stringify(line)}\n`);
      } catch {
        warn();
      }
    },
  };
}
