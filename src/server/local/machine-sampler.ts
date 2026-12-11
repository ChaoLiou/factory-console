import os from "node:os";

// 只讀記憶體裡的 os 回報。不讀 /proc、不叫外部程式、不寫檔。

interface CpuTimes {
  times: { idle: number; user: number; nice: number; sys: number; irq: number };
}

export interface MachineSampler {
  start(): void;
  stop(): void;
  snapshot(): { now: number | null; avg: number | null; minutes: number };
}

const SAMPLE_SECONDS_DEFAULT = 10;
const MIN_FOR_AVG = 6;
const MAX_MINUTES = 5;

function totals(cpus: CpuTimes[]): { idle: number; total: number } {
  let idle = 0;
  let total = 0;
  for (const c of cpus) {
    const t = c.times;
    idle += t.idle;
    total += t.user + t.nice + t.sys + t.idle + t.irq;
  }
  return { idle, total };
}

export function createMachineSampler(
  deps: { cpus?: () => CpuTimes[]; intervalMs?: number; keep?: number } = {},
): MachineSampler {
  const cpus = deps.cpus ?? (() => os.cpus());
  const intervalMs = deps.intervalMs ?? SAMPLE_SECONDS_DEFAULT * 1000;
  const keep = deps.keep ?? 30;

  let base: { idle: number; total: number } | null = null;
  let buffer: number[] = []; // 忙碌比例 0..1
  let timer: ReturnType<typeof setInterval> | null = null;

  function sample(): void {
    let cur: { idle: number; total: number };
    try {
      cur = totals(cpus());
    } catch {
      return; // 失敗略過，不清緩衝、不動基準
    }
    if (base === null) {
      base = cur;
      return;
    }
    const dTotal = cur.total - base.total;
    if (!(dTotal > 0)) return;
    const busy = Math.min(1, Math.max(0, 1 - (cur.idle - base.idle) / dTotal));
    base = cur;
    buffer.push(busy);
    if (buffer.length > keep) buffer = buffer.slice(buffer.length - keep);
  }

  return {
    start() {
      if (timer !== null) return;
      sample();
      timer = setInterval(sample, intervalMs);
      timer.unref();
    },
    stop() {
      if (timer === null) return;
      clearInterval(timer);
      timer = null;
    },
    snapshot() {
      const n = buffer.length;
      if (n === 0) return { now: null, avg: null, minutes: 0 };
      const now = Math.round(buffer[n - 1]! * 100);
      const avg =
        n < MIN_FOR_AVG ? null : Math.round((buffer.reduce((a, b) => a + b, 0) / n) * 100);
      const minutes = Math.min(MAX_MINUTES, Math.floor((n * (intervalMs / 1000)) / 60));
      return { now, avg, minutes };
    },
  };
}

const GB = 1024 ** 3;

export function readMemory(
  deps: { total?: () => number; free?: () => number } = {},
): { percent: number; used_gb: number; total_gb: number } {
  const total = (deps.total ?? os.totalmem)();
  const free = (deps.free ?? os.freemem)();
  if (!(total > 0) || !(free >= 0) || free > total) throw new Error("memory reading invalid");
  const used = total - free;
  return {
    percent: Math.round((used / total) * 100),
    used_gb: Math.round((used / GB) * 10) / 10,
    total_gb: Math.round((total / GB) * 10) / 10,
  };
}
