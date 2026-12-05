import { describe, expect, it } from "vitest";
import { listTaskContainers, readLog, DockerRunError, type DockerRun, type DockerResult } from "./docker.ts";

const NOW = new Date("2026-01-01T01:00:00.000Z");
const now = () => NOW;

function id(n: number): string {
  return n.toString(16).padStart(64, "0");
}

function ts(i: number): string {
  return new Date(Date.UTC(2026, 0, 1, 0, 0, 0) + i * 1000).toISOString().replace(".000Z", ".000000000Z");
}

interface FakeContainer {
  id: string;
  name?: string;
  labels?: Record<string, string>;
  state?: {
    Status: string;
    ExitCode?: number;
    OOMKilled?: boolean;
    Health?: { Status: string };
    StartedAt?: string;
  };
  stdout?: string[]; // 已含時間的原始行
  stderr?: string[];
  logFail?: boolean;
}

function inspectOf(c: FakeContainer): unknown {
  return {
    Id: c.id,
    Name: `/${c.name ?? "fac-實作-1-000000"}`,
    Config: { Labels: c.labels ?? { "fac.task": "7", "fac.skill": "fac-implement" } },
    State: c.state ?? { Status: "running", ExitCode: 0, StartedAt: "2026-01-01T00:30:00.000000000Z" },
  };
}

function ok(stdout: string, stderr = "", code = 0): DockerResult {
  return { stdout, stderr, code };
}

interface Fake {
  run: DockerRun;
  calls: string[][];
}

function fake(
  containers: FakeContainer[],
  opts: { psIds?: string[]; override?: (args: readonly string[]) => DockerResult | Error | undefined } = {},
): Fake {
  const calls: string[][] = [];
  const run: DockerRun = async (args) => {
    calls.push([...args]);
    const o = opts.override?.(args);
    if (o instanceof Error) throw o;
    if (o) return o;
    const sub = args[0];
    if (sub === "ps") {
      const ids = opts.psIds ?? containers.map((c) => c.id);
      return ok(ids.map((i) => `${i}\n`).join(""));
    }
    if (sub === "inspect") {
      const want = args.slice(1);
      const found = containers.filter((c) => want.includes(c.id));
      return ok(JSON.stringify(found.map(inspectOf)));
    }
    if (sub === "logs") {
      const cid = args[args.length - 1]!;
      const c = containers.find((x) => x.id === cid);
      if (!c || c.logFail) return ok("", "Error: boom", 1);
      const tail = args.includes("--tail");
      const out = c.stdout ?? [];
      const err = c.stderr ?? [];
      if (tail) {
        const n = Number(args[args.indexOf("--tail") + 1]);
        return ok(out.slice(-n).map((l) => l + "\n").join(""), err.slice(-n).map((l) => l + "\n").join(""));
      }
      return ok(out.map((l) => l + "\n").join(""), err.map((l) => l + "\n").join(""));
    }
    throw new Error(`unexpected ${sub}`);
  };
  return { run, calls };
}

function lines(n: number, prefix = "line"): string[] {
  return Array.from({ length: n }, (_, i) => `${ts(i)} ${prefix} ${i}`);
}

async function one(c: FakeContainer) {
  const f = fake([c]);
  const r = await listTaskContainers(7, f.run, now);
  if (r.status !== "ok") throw new Error("expected ok");
  return { r, f };
}

describe("狀態對照", () => {
  const cases: [string, FakeContainer["state"], "running" | "failed" | null][] = [
    ["running 健康", { Status: "running", ExitCode: 0, StartedAt: "2026-01-01T00:30:00Z" }, "running"],
    ["running 無健康檢查", { Status: "running", StartedAt: "2026-01-01T00:30:00Z" }, "running"],
    ["running healthy", { Status: "running", Health: { Status: "healthy" }, StartedAt: "2026-01-01T00:30:00Z" }, "running"],
    ["running unhealthy", { Status: "running", Health: { Status: "unhealthy" }, StartedAt: "2026-01-01T00:30:00Z" }, "failed"],
    ["restarting", { Status: "restarting", StartedAt: "2026-01-01T00:30:00Z" }, "failed"],
    ["created", { Status: "created", StartedAt: "0001-01-01T00:00:00Z" }, "running"],
    ["paused", { Status: "paused", StartedAt: "2026-01-01T00:30:00Z" }, "running"],
    ["exited 非 0", { Status: "exited", ExitCode: 2, StartedAt: "2026-01-01T00:30:00Z" }, "failed"],
    ["exited OOM", { Status: "exited", ExitCode: 0, OOMKilled: true, StartedAt: "2026-01-01T00:30:00Z" }, "failed"],
    ["dead", { Status: "dead", ExitCode: 1, StartedAt: "2026-01-01T00:30:00Z" }, "failed"],
    ["exited 0", { Status: "exited", ExitCode: 0, StartedAt: "2026-01-01T00:30:00Z" }, null],
  ];
  for (const [name, state, want] of cases) {
    it(name, async () => {
      const { r } = await one({ id: id(1), state });
      if (r.status !== "ok") throw new Error();
      if (want === null) expect(r.containers).toEqual([]);
      else {
        expect(r.containers).toHaveLength(1);
        expect(r.containers[0]!.state).toBe(want);
      }
    });
  }
});

describe("欄位", () => {
  it("名稱去掉開頭斜線，站與 skill 對得上，跑了多久用 now 算", async () => {
    const { r } = await one({ id: id(1), name: "fac-實作-7-003000" });
    if (r.status !== "ok") throw new Error();
    const c = r.containers[0]!;
    expect(c.name).toBe("fac-實作-7-003000");
    expect(c.skill).toBe("fac-implement");
    expect(c.station).toBe("實作");
    expect(c.started_at).toBe("2026-01-01T00:30:00.000000000Z");
    expect(c.elapsed_s).toBe(1800);
  });

  it("skill 對不上站是 null，沒有標籤 skill 也是 null", async () => {
    const a = await one({ id: id(1), labels: { "fac.task": "7", "fac.skill": "other" } });
    const b = await one({ id: id(1), labels: { "fac.task": "7" } });
    if (a.r.status !== "ok" || b.r.status !== "ok") throw new Error();
    expect(a.r.containers[0]!.skill).toBe("other");
    expect(a.r.containers[0]!.station).toBeNull();
    expect(b.r.containers[0]!.skill).toBeNull();
    expect(b.r.containers[0]!.station).toBeNull();
  });

  it("started_at 是 0001 或缺就是 null，elapsed_s 也是 null", async () => {
    const a = await one({ id: id(1), state: { Status: "created", StartedAt: "0001-01-01T00:00:00Z" } });
    const b = await one({ id: id(1), state: { Status: "created" } });
    for (const x of [a, b]) {
      if (x.r.status !== "ok") throw new Error();
      expect(x.r.containers[0]!.started_at).toBeNull();
      expect(x.r.containers[0]!.elapsed_s).toBeNull();
    }
  });

  it("elapsed_s 最小是 0", async () => {
    const { r } = await one({ id: id(1), state: { Status: "running", StartedAt: "2026-01-01T02:00:00Z" } });
    if (r.status !== "ok") throw new Error();
    expect(r.containers[0]!.elapsed_s).toBe(0);
  });

  it("回應裡沒有容器 id", async () => {
    const { r } = await one({ id: id(255) });
    expect(JSON.stringify(r)).not.toContain(id(255));
    expect(JSON.stringify(r)).not.toContain('"id"');
  });

  it("由舊到新，null 排最後，同時間依名稱", async () => {
    const mk = (n: number, name: string, at?: string): FakeContainer => ({
      id: id(n),
      name,
      state: { Status: "running", ...(at ? { StartedAt: at } : {}) },
    });
    const f = fake([
      mk(1, "c", undefined),
      mk(2, "b", "2026-01-01T00:20:00Z"),
      mk(3, "a", "2026-01-01T00:20:00Z"),
      mk(4, "d", "2026-01-01T00:10:00Z"),
    ]);
    const r = await listTaskContainers(7, f.run, now);
    if (r.status !== "ok") throw new Error();
    expect(r.containers.map((c) => c.name)).toEqual(["d", "a", "b", "c"]);
  });
});

describe("零個容器與只讀", () => {
  it("ps 回空時假的 DockerRun 只被呼叫一次", async () => {
    const f = fake([]);
    const r = await listTaskContainers(7, f.run, now);
    expect(r).toEqual({ status: "ok", containers: [] });
    expect(f.calls).toHaveLength(1);
    expect(f.calls[0]![0]).toBe("ps");
  });

  it("所有呼叫的第一個非旗標參數只有 ps、inspect、logs，id 都合格式", async () => {
    const big = lines(200);
    const f = fake([
      { id: id(1), stdout: big },
      { id: id(2), stdout: lines(3) },
    ]);
    await listTaskContainers(7, f.run, now);
    const subs = new Set<string>();
    for (const args of f.calls) {
      const sub = args.find((a) => !a.startsWith("-"))!;
      subs.add(sub);
      expect(["ps", "inspect", "logs"]).toContain(sub);
      if (sub !== "ps") {
        const rest = args.slice(args.indexOf(sub) + 1).filter((a, i, all) => !a.startsWith("-") && all[i - 1] !== "--tail");
        for (const a of rest) expect(a).toMatch(/^[0-9a-f]{64}$/);
      }
    }
    expect(subs).toEqual(new Set(["ps", "inspect", "logs"]));
  });

  it("ps 用的標籤篩選帶任務編號，沒有 shell 字元", async () => {
    const f = fake([]);
    await listTaskContainers(7, f.run, now);
    expect(f.calls[0]).toContain("label=fac.task=7");
  });

  it("ps 回的不合格式的 id 不會被拿去下指令", async () => {
    const f = fake([{ id: id(1) }], { psIds: [id(1), "--all; rm -rf /", "ABC", id(1).toUpperCase()] });
    await listTaskContainers(7, f.run, now);
    for (const args of f.calls) {
      expect(args.join(" ")).not.toContain("rm -rf");
      expect(args.join(" ")).not.toContain("ABC");
    }
  });
});

describe("讀不到", () => {
  const unreadable = async (override: (args: readonly string[]) => DockerResult | Error | undefined) => {
    const f = fake([{ id: id(1) }], { override });
    return listTaskContainers(7, f.run, now);
  };

  it("ENOENT", async () => {
    expect(await unreadable(() => new DockerRunError("enoent"))).toEqual({
      status: "unreadable",
      reason: "找不到 docker 指令",
    });
  });

  it("連不上", async () => {
    const r = await unreadable(() => ok("", "Cannot connect to the Docker daemon at unix:///x. Is it running?\nsecond", 1));
    expect(r).toEqual({
      status: "unreadable",
      reason: "連不上 Docker：Cannot connect to the Docker daemon at unix:///x. Is it running?",
    });
  });

  it("連不上的原因截 200 字元", async () => {
    const r = await unreadable(() => ok("", "Cannot connect " + "x".repeat(500), 1));
    if (r.status !== "unreadable") throw new Error();
    expect(r.reason.length).toBeLessThanOrEqual("連不上 Docker：".length + 200);
  });

  it("逾時", async () => {
    expect(await unreadable(() => new DockerRunError("timeout"))).toEqual({
      status: "unreadable",
      reason: "Docker 沒有及時回應",
    });
  });

  it("輸出超限", async () => {
    expect(await unreadable(() => new DockerRunError("too-large"))).toEqual({
      status: "unreadable",
      reason: "Docker 的輸出太大",
    });
  });

  it("inspect 不是 JSON", async () => {
    const r = await unreadable((a) => (a[0] === "inspect" ? ok("not json") : undefined));
    expect(r).toEqual({ status: "unreadable", reason: "看不懂 Docker 的回應" });
  });

  it("inspect 是 JSON 但不是陣列", async () => {
    const r = await unreadable((a) => (a[0] === "inspect" ? ok("{}") : undefined));
    expect(r).toEqual({ status: "unreadable", reason: "看不懂 Docker 的回應" });
  });

  it("inspect 逾時也是 unreadable", async () => {
    const r = await unreadable((a) => (a[0] === "inspect" ? new DockerRunError("timeout") : undefined));
    expect(r).toEqual({ status: "unreadable", reason: "Docker 沒有及時回應" });
  });
});

describe("--rm 與標籤", () => {
  it("inspect 少回的不列，也不當錯誤", async () => {
    const f = fake([{ id: id(1) }], { psIds: [id(1), id(2)] });
    const r = await listTaskContainers(7, f.run, now);
    if (r.status !== "ok") throw new Error();
    expect(r.containers).toHaveLength(1);
  });

  it("全部消失（inspect 回 [] 加非 0）是空，不是錯", async () => {
    const f = fake([], {
      psIds: [id(1)],
      override: (a) => (a[0] === "inspect" ? ok("[]", "Error: No such object", 1) : undefined),
    });
    expect(await listTaskContainers(7, f.run, now)).toEqual({ status: "ok", containers: [] });
  });

  it("標籤 fac.task 不符的丟掉", async () => {
    const f = fake([
      { id: id(1), labels: { "fac.task": "8" } },
      { id: id(2), labels: { "fac.task": "7" } },
      { id: id(3), labels: {} },
    ]);
    const r = await listTaskContainers(7, f.run, now);
    if (r.status !== "ok") throw new Error();
    expect(r.containers).toHaveLength(1);
    // 被丟掉的不讀 log
    const logged = f.calls.filter((a) => a[0] === "logs").map((a) => a[a.length - 1]);
    expect(logged).toEqual([id(2)]);
  });

  it("inspect 回了沒請求過的 id 也丟掉", async () => {
    const f = fake([{ id: id(1) }], {
      override: (a) =>
        a[0] === "inspect" ? ok(JSON.stringify([inspectOf({ id: id(1) }), inspectOf({ id: id(9) })])) : undefined,
    });
    const r = await listTaskContainers(7, f.run, now);
    if (r.status !== "ok") throw new Error();
    expect(r.containers).toHaveLength(1);
  });
});

describe("log", () => {
  const logOf = async (c: FakeContainer) => {
    const { r, f } = await one(c);
    if (r.status !== "ok") throw new Error();
    return { log: r.containers[0]!.log, f };
  };

  it("199 行：全拿到，沒有第四道指令", async () => {
    const { log, f } = await logOf({ id: id(1), stdout: lines(199) });
    if (log.status !== "ok") throw new Error();
    expect(log.lines).toHaveLength(199);
    expect(log.total).toBe(199);
    expect(log.total_exceeds).toBe(false);
    expect(f.calls.filter((a) => a[0] === "logs")).toHaveLength(1);
  });

  it("200 行：total 200，不超過", async () => {
    const { log, f } = await logOf({ id: id(1), stdout: lines(200) });
    if (log.status !== "ok") throw new Error();
    expect(log.lines).toHaveLength(200);
    expect(log.total).toBe(200);
    expect(log.total_exceeds).toBe(false);
    expect(f.calls.filter((a) => a[0] === "logs")).toHaveLength(2);
  });

  it("超過 200 行：只回最後 200 行，total 是全部", async () => {
    const { log } = await logOf({ id: id(1), stdout: lines(250) });
    if (log.status !== "ok") throw new Error();
    expect(log.lines).toHaveLength(200);
    expect(log.lines[0]!.text).toBe("line 50");
    expect(log.lines[199]!.text).toBe("line 249");
    expect(log.total).toBe(250);
    expect(log.total_exceeds).toBe(false);
  });

  it("數行數碰到上限：total_exceeds 為真", async () => {
    const f = fake([{ id: id(1), stdout: lines(250) }], {
      override: (a) => (a[0] === "logs" && !a.includes("--tail") ? new DockerRunError("too-large") : undefined),
    });
    const r = await listTaskContainers(7, f.run, now);
    if (r.status !== "ok") throw new Error();
    const log = r.containers[0]!.log;
    if (log.status !== "ok") throw new Error();
    expect(log.lines).toHaveLength(200);
    expect(log.total_exceeds).toBe(true);
    expect(log.total).toBeGreaterThanOrEqual(200);
  });

  it("沒有輸出：lines 是空陣列", async () => {
    const { log } = await logOf({ id: id(1) });
    expect(log).toEqual({ status: "ok", lines: [], total: 0, total_exceeds: false });
  });

  it("一個容器 log 失敗，只標它，另一個照列", async () => {
    const f = fake([
      { id: id(1), name: "a", logFail: true },
      { id: id(2), name: "b", stdout: lines(1) },
    ]);
    const r = await listTaskContainers(7, f.run, now);
    if (r.status !== "ok") throw new Error();
    expect(r.containers[0]!.log.status).toBe("unreadable");
    expect(r.containers[1]!.log.status).toBe("ok");
  });

  it("at 轉成 ISO 8601，解不出來就是 null 且整行當文字", async () => {
    const { log } = await logOf({ id: id(1), stdout: [`${ts(1)} hello`, "沒有時間 的一行"] });
    if (log.status !== "ok") throw new Error();
    const hello = log.lines.find((l) => l.text === "hello")!;
    expect(hello.at).toBe("2026-01-01T00:00:01.000Z");
    const bare = log.lines.find((l) => l.text === "沒有時間 的一行")!;
    expect(bare.at).toBeNull();
  });

  it("單行超過 20000 字元截斷並加標示", async () => {
    const { log } = await logOf({ id: id(1), stdout: [`${ts(0)} ${"x".repeat(25000)}`] });
    if (log.status !== "ok") throw new Error();
    const t = log.lines[0]!.text;
    expect(t.endsWith("…（已截斷）")).toBe(true);
    expect(t.length).toBeLessThan(20100);
    expect(t.startsWith("x".repeat(20000))).toBe(true);
  });

  it("剛好 20000 字元不截斷", async () => {
    const { log } = await logOf({ id: id(1), stdout: [`${ts(0)} ${"x".repeat(20000)}`] });
    if (log.status !== "ok") throw new Error();
    expect(log.lines[0]!.text).toBe("x".repeat(20000));
  });

  it("去掉 ANSI 控制碼", async () => {
    const { log } = await logOf({ id: id(1), stdout: [`${ts(0)} \u001b[31mred\u001b[0m and \u001b[1;32mgreen\u001b[0m`] });
    if (log.status !== "ok") throw new Error();
    expect(log.lines[0]!.text).toBe("red and green");
  });

  it("stdout 與 stderr 依時間合併，時間相同 stdout 在前", async () => {
    const { log } = await logOf({
      id: id(1),
      stdout: [`${ts(1)} out1`, `${ts(3)} out3`, `${ts(4)} out4same`],
      stderr: [`${ts(2)} err2`, `${ts(4)} err4same`],
    });
    if (log.status !== "ok") throw new Error();
    expect(log.lines.map((l) => l.text)).toEqual(["out1", "err2", "out3", "out4same", "err4same"]);
  });
});

describe("遮憑證", () => {
  const tok = "ghp_" + "Ab1Cd2Ef3Gh4Ij5Kl6Mn7";

  it("log 裡的像憑證字串在回傳值裡找不到", async () => {
    const { r } = await one({
      id: id(1),
      stdout: [`${ts(1)} using ${tok}`, `${ts(2)} GH_TOKEN=hunter2`],
      stderr: [`${ts(3)} Authorization: Bearer abcdef`],
    });
    const json = JSON.stringify(r);
    expect(json).not.toContain(tok);
    expect(json).not.toContain("hunter2");
    expect(json).not.toContain("abcdef");
    expect(json).toContain("[已遮]");
  });

  it("先遮再截斷：權杖跨過截斷點也遮得掉", async () => {
    const { r } = await one({ id: id(1), stdout: [`${ts(1)} ${"x".repeat(19990)} ${tok}`] });
    expect(JSON.stringify(r)).not.toContain("Ab1Cd2");
  });

  it("錯誤原因裡的像憑證字串找不到", async () => {
    const f = fake([{ id: id(1) }], { override: () => ok("", `Cannot connect ${tok}`, 1) });
    const r = await listTaskContainers(7, f.run, now);
    expect(JSON.stringify(r)).not.toContain(tok);
    expect(JSON.stringify(r)).toContain("[已遮]");
    const log = await readLog(id(1), fake([{ id: id(1) }], { override: () => ok("", `boom ${tok}`, 1) }).run);
    expect(JSON.stringify(log)).not.toContain(tok);
  });
});

describe("readLog", () => {
  it("id 格式不合就不下指令", async () => {
    const f = fake([]);
    const r = await readLog("--all", f.run);
    expect(r.status).toBe("unreadable");
    expect(f.calls).toHaveLength(0);
  });

  it("下的是 logs --timestamps --tail 200 <id>", async () => {
    const f = fake([{ id: id(1), stdout: lines(1) }]);
    await readLog(id(1), f.run);
    expect(f.calls[0]).toEqual(["logs", "--timestamps", "--tail", "200", id(1)]);
  });
});
