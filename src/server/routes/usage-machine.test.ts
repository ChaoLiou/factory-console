import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os, { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MachineUsage, UsageResponse } from "../../shared/model.ts";
import { createMachineSampler } from "../local/machine-sampler.ts";
import { registerUsageRoutes, type UsageRouteOptions } from "./usage.ts";

// 數 node:fs 的 readFileSync 被叫幾次。其他照原樣。
const counts = vi.hoisted(() => ({ readFileSync: 0 }));
vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return {
    ...actual,
    readFileSync: ((...a: Parameters<typeof actual.readFileSync>) => {
      counts.readFileSync++;
      return (actual.readFileSync as (...x: unknown[]) => unknown)(...a);
    }) as typeof actual.readFileSync,
  };
});

const NOW = "2026-12-11T12:01:00.000Z";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "usage-machine-route-"));
  counts.readFileSync = 0;
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

const SEED_MACHINE = {
  cpu: { now: 38, avg: 41, minutes: 5 },
  memory: { percent: 52, used_gb: 4.1, total_gb: 7.8 },
};

function appOf(over: Partial<UsageRouteOptions> = {}, source: "github" | "seed" = "github", seedMachine?: unknown): Hono {
  if (seedMachine !== undefined || source === "seed") {
    writeFileSync(join(dir, "usage.json"), JSON.stringify({ quota: {}, ...(seedMachine === undefined ? {} : { machine: seedMachine }) }));
  }
  const app = new Hono();
  registerUsageRoutes(app, {
    source,
    now: () => NOW,
    dirs: {
      runningFile: join(dir, "dispatch-running.json"),
      outcomeFile: join(dir, "dispatch-outcome.json"),
      traceDir: join(dir, "traces"),
      ...(source === "seed" ? { seedUsageFile: join(dir, "usage.json") } : {}),
    },
    ...over,
  });
  return app;
}

async function get(app: Hono, q = ""): Promise<{ status: number; body: UsageResponse; text: string }> {
  const res = await app.request(`/api/usage${q}`);
  const text = await res.text();
  return { status: res.status, body: JSON.parse(text) as UsageResponse, text };
}

const fakeCpus = () => [{ times: { idle: 50, user: 40, nice: 0, sys: 10, irq: 0 } }];

describe("GET /api/usage 的 machine（github 模式）", () => {
  it("沒給取樣器：{ ok: false }", async () => {
    const { body, status } = await get(appOf());
    expect(status).toBe(200);
    expect(body.machine).toEqual({ ok: false });
  });

  it("給了取樣器：snapshot 加當下的記憶體", async () => {
    const machine = { start() {}, stop() {}, snapshot: () => ({ now: 20, avg: 30, minutes: 2 }) };
    const { body } = await get(
      appOf({
        machine,
        deps: { readMemory: () => ({ percent: 60, used_gb: 4.7, total_gb: 7.8 }) },
      }),
    );
    expect(body.machine).toEqual({
      ok: true,
      cpu: { now: 20, avg: 30, minutes: 2 },
      memory: { percent: 60, used_gb: 4.7, total_gb: 7.8 },
    });
  });

  it("來源丟錯：那一塊 ok: false，其他四塊照回、HTTP 200", async () => {
    const machine = {
      start() {},
      stop() {},
      snapshot: () => {
        throw new Error("boom");
      },
    };
    const { body, status } = await get(appOf({ machine, deps: { readWorkers: () => [] } }));
    expect(status).toBe(200);
    expect(body.machine).toEqual({ ok: false });
    expect(body.workers.ok).toBe(true);
    expect(body.cooldown).toBeDefined();
    expect(body.quota).toBeDefined();
    expect(body.claude).toBeDefined();
  });

  it("記憶體讀取丟錯：那一塊 ok: false", async () => {
    const machine = { start() {}, stop() {}, snapshot: () => ({ now: 1, avg: null, minutes: 0 }) };
    const { body } = await get(
      appOf({
        machine,
        deps: {
          readMemory: () => {
            throw new Error("bad");
          },
        },
      }),
    );
    expect(body.machine).toEqual({ ok: false });
  });

  it("回應 JSON 的字串值沒有 / 開頭的路徑，也沒有主機名稱", async () => {
    const machine = { start() {}, stop() {}, snapshot: () => ({ now: 20, avg: 30, minutes: 2 }) };
    const { body, text } = await get(appOf({ machine }));
    const strings: string[] = [];
    const walk = (v: unknown): void => {
      if (typeof v === "string") strings.push(v);
      else if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === "object") Object.values(v).forEach(walk);
    };
    walk(body);
    expect(strings.filter((s) => s.startsWith("/"))).toEqual([]);
    expect(text).not.toContain(os.hostname());
  });

  it("github 模式帶 seed-usage=machine-full 與不帶相同", async () => {
    const machine = { start() {}, stop() {}, snapshot: () => ({ now: 20, avg: 30, minutes: 2 }) };
    const mem = { readMemory: () => ({ percent: 60, used_gb: 4.7, total_gb: 7.8 }) };
    const app = appOf({ machine, deps: mem });
    const plain = (await get(app)).body.machine;
    for (const v of ["machine-warn", "machine-full", "machine-warming", "fail-machine"]) {
      expect((await get(app, `?seed-usage=${v}`)).body.machine).toEqual(plain);
    }
  });
});

describe("seed 模式的 machine", () => {
  let cpusSpy: ReturnType<typeof vi.spyOn>;
  let memSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    cpusSpy = vi.spyOn(os, "cpus");
    memSpy = vi.spyOn(os, "totalmem");
  });

  const m = async (q: string, seedMachine: unknown = SEED_MACHINE): Promise<MachineUsage | undefined> =>
    (await get(appOf({}, "seed", seedMachine), q)).body.machine;

  it("預設：讀 seed/usage.json，有餘裕、avg 有值", async () => {
    const r = await m("");
    expect(r).toEqual({ ok: true, ...SEED_MACHINE });
    if (r?.ok) {
      expect(r.cpu.avg).not.toBeNull();
      expect(r.cpu.avg!).toBeLessThan(80);
      expect(r.memory.percent).toBeLessThan(80);
    }
  });

  it("seed/usage.json 沒有 machine：{ ok: false }", async () => {
    const app = appOf({}, "seed");
    expect((await get(app)).body.machine).toEqual({ ok: false });
  });

  it("machine-warn：CPU 平均 84、記憶體 71", async () => {
    const r = await m("?seed-usage=machine-warn");
    expect(r).toMatchObject({ ok: true, cpu: { avg: 84 }, memory: { percent: 71 } });
  });

  it("machine-full：CPU 平均 97、記憶體 96", async () => {
    const r = await m("?seed-usage=machine-full");
    expect(r).toMatchObject({ ok: true, cpu: { avg: 97 }, memory: { percent: 96 } });
  });

  it("machine-warming：now 22、avg null、minutes 0", async () => {
    const r = await m("?seed-usage=machine-warming");
    expect(r).toMatchObject({ ok: true, cpu: { now: 22, avg: null, minutes: 0 } });
  });

  it("fail-machine：{ ok: false }，其他塊照回", async () => {
    const { body } = await get(appOf({}, "seed", SEED_MACHINE), "?seed-usage=fail-machine");
    expect(body.machine).toEqual({ ok: false });
    expect(body.workers).toBeDefined();
  });

  it("不呼叫 os", async () => {
    await m("");
    await m("?seed-usage=machine-full");
    expect(cpusSpy).not.toHaveBeenCalled();
    expect(memSpy).not.toHaveBeenCalled();
  });
});

describe("請求預算", () => {
  it("60 秒、每 30 秒一次：路由不叫 cpus()，取樣器 ≤ 7 次，沒有 readFileSync 與出站請求", async () => {
    vi.useFakeTimers();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const osCpus = vi.spyOn(os, "cpus");
    let samplerCpus = 0;
    const sampler = createMachineSampler({
      cpus: () => {
        samplerCpus++;
        return fakeCpus();
      },
    });
    sampler.start();
    const app = appOf({ machine: sampler });
    const before = counts.readFileSync;
    let routeCpus = 0;
    for (let t = 0; t < 60; t += 30) {
      const c0 = samplerCpus;
      await get(app);
      routeCpus += samplerCpus - c0 + osCpus.mock.calls.length;
      vi.advanceTimersByTime(30_000);
    }
    sampler.stop();
    expect(routeCpus).toBe(0);
    expect(samplerCpus).toBeLessThanOrEqual(7);
    expect(counts.readFileSync - before).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
