import { describe, expect, it } from "vitest";
import { machineLevel, MACHINE_FULL_PERCENT, MACHINE_WARN_PERCENT } from "./machine-level.ts";
import type { MachineUsage } from "./model.ts";

type Ok = Extract<MachineUsage, { ok: true }>;

const m = (cpuAvg: number | null, mem: number): Ok => ({
  ok: true,
  cpu: { now: cpuAvg, avg: cpuAvg, minutes: 5 },
  memory: { percent: mem, used_gb: 1, total_gb: 8 },
});

describe("machineLevel 門檻邊界", () => {
  it("門檻常數是 80 與 95", () => {
    expect(MACHINE_WARN_PERCENT).toBe(80);
    expect(MACHINE_FULL_PERCENT).toBe(95);
  });

  it("記憶體：79 ok、80 warn、94 warn、95 full", () => {
    expect(machineLevel(m(10, 79)).level).toBe("ok");
    expect(machineLevel(m(10, 80)).level).toBe("warn");
    expect(machineLevel(m(10, 94)).level).toBe("warn");
    expect(machineLevel(m(10, 95)).level).toBe("full");
  });

  it("CPU：79 ok、80 warn、94 warn、95 full", () => {
    expect(machineLevel(m(79, 10)).level).toBe("ok");
    expect(machineLevel(m(80, 10)).level).toBe("warn");
    expect(machineLevel(m(94, 10)).level).toBe("warn");
    expect(machineLevel(m(95, 10)).level).toBe("full");
  });
});

describe("machineLevel causes", () => {
  it("兩個都達到：causes 有兩個", () => {
    expect(machineLevel(m(85, 90))).toEqual({ level: "warn", causes: ["cpu", "memory"] });
    expect(machineLevel(m(96, 97))).toEqual({ level: "full", causes: ["cpu", "memory"] });
  });

  it("只有達到該級門檻的才算原因", () => {
    expect(machineLevel(m(96, 85))).toEqual({ level: "full", causes: ["cpu"] });
    expect(machineLevel(m(50, 96))).toEqual({ level: "full", causes: ["memory"] });
  });

  it("avg 是 null：結論只依記憶體", () => {
    expect(machineLevel(m(null, 50))).toEqual({ level: "ok", causes: [] });
    expect(machineLevel(m(null, 96))).toEqual({ level: "full", causes: ["memory"] });
  });

  it("ok：causes 為空", () => {
    expect(machineLevel(m(10, 10))).toEqual({ level: "ok", causes: [] });
  });
});
