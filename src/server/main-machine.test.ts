import { describe, expect, it, vi } from "vitest";
import { planMachineSampler, startServer } from "./main.ts";

const base = { port: 0, repo: "a/b", hasCredential: () => false, webRoot: "/x" } as const;

describe("機器取樣器的起停", () => {
  it("github 模式：建立並 start", () => {
    const fake = { start: vi.fn(), stop: vi.fn(), snapshot: () => ({ now: null, avg: null, minutes: 0 }) };
    const create = vi.fn(() => fake);
    expect(planMachineSampler("github", create)).toBe(fake);
    expect(create).toHaveBeenCalledTimes(1);
    expect(fake.start).toHaveBeenCalledTimes(1);
  });

  it("seed 模式：不建立", () => {
    const create = vi.fn();
    expect(planMachineSampler("seed", create)).toBeUndefined();
    expect(create).not.toHaveBeenCalled();
  });

  it("關閉伺服器時 stop", async () => {
    const machine = { start: vi.fn(), stop: vi.fn(), snapshot: () => ({ now: null, avg: null, minutes: 0 }) };
    const s = await startServer({ ...base, source: "github", machine });
    expect(machine.stop).not.toHaveBeenCalled();
    s.close();
    expect(machine.stop).toHaveBeenCalledTimes(1);
  });
});
