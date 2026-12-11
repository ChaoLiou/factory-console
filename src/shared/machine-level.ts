import type { MachineUsage } from "./model.ts";

// 門檻只寫在這裡。伺服器不判結論，所以不 import 它。
export const MACHINE_WARN_PERCENT = 80;
export const MACHINE_FULL_PERCENT = 95;

export type MachineLevel = "ok" | "warn" | "full";
export type MachineCause = "cpu" | "memory";

export function machineLevel(m: Extract<MachineUsage, { ok: true }>): {
  level: MachineLevel;
  causes: MachineCause[];
} {
  // cpu.avg 是 null（還在量）時 CPU 不參與，結論只依記憶體。
  const readings: [MachineCause, number | null][] = [
    ["cpu", m.cpu.avg],
    ["memory", m.memory.percent],
  ];
  const reached = (threshold: number): MachineCause[] =>
    readings.filter(([, v]) => v !== null && v >= threshold).map(([c]) => c);

  const full = reached(MACHINE_FULL_PERCENT);
  if (full.length > 0) return { level: "full", causes: full };
  const warn = reached(MACHINE_WARN_PERCENT);
  if (warn.length > 0) return { level: "warn", causes: warn };
  return { level: "ok", causes: [] };
}
