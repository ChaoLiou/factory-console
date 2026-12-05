import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp, type AppOptions } from "../app.ts";
import { DockerRunError, type DockerRun } from "../docker/docker.ts";

const PORT = 4870;
const HOST = `127.0.0.1:${PORT}`;
const NOW = "2026-01-01T01:00:00.000Z";
const ID = "a".repeat(64);

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function seedDir(containers?: unknown): string {
  const d = mkdtempSync(join(tmpdir(), "containers-route-"));
  dirs.push(d);
  mkdirSync(d, { recursive: true });
  if (containers !== undefined) {
    writeFileSync(join(d, "containers.json"), typeof containers === "string" ? containers : JSON.stringify(containers));
  }
  return d;
}

function make(extra: Partial<AppOptions> = {}) {
  const calls: string[][] = [];
  const run: DockerRun = vi.fn(async (args) => {
    calls.push([...args]);
    return { stdout: "", stderr: "", code: 0 };
  });
  const app = createApp({
    port: PORT,
    repo: "a/b",
    source: "github",
    hasCredential: () => false,
    webRoot: "/nonexistent",
    now: () => NOW,
    docker: run,
    ...extra,
  });
  return { app, run, calls };
}

const get = (app: ReturnType<typeof make>["app"], path: string, headers: Record<string, string> = { Host: HOST }) =>
  app.request(path, { headers });

describe("GET /api/tasks/:number/containers（github 模式）", () => {
  it("編號不合法回 400「任務編號不合法」", async () => {
    const { app, run } = make();
    for (const bad of ["abc", "1x", "-1", "1.5"]) {
      const res = await get(app, `/api/tasks/${bad}/containers`);
      expect(res.status).toBe(400);
      expect(await res.text()).toBe("任務編號不合法");
    }
    expect(run).not.toHaveBeenCalled();
  });

  it("docker 指令不存在：200 加 unreadable", async () => {
    const run: DockerRun = async () => {
      throw new DockerRunError("enoent");
    };
    const { app } = make({ docker: run });
    const res = await get(app, "/api/tasks/7/containers");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "unreadable", reason: "找不到 docker 指令" });
  });

  it("沒有 reader、沒有憑證也回得出", async () => {
    const { app } = make();
    const res = await get(app, "/api/tasks/7/containers");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", containers: [] });
  });

  it("Host 不對回 403", async () => {
    const { app } = make();
    const res = await get(app, "/api/tasks/7/containers", { Host: "evil.example:4870" });
    expect(res.status).toBe(403);
  });

  it("回應帶 no-store", async () => {
    const { app } = make();
    const res = await get(app, "/api/tasks/7/containers");
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("POST、PUT、DELETE 不被接受", async () => {
    const { app } = make();
    for (const method of ["POST", "PUT", "DELETE"]) {
      const res = await app.request("/api/tasks/7/containers", {
        method,
        headers: { Host: HOST, Origin: `http://${HOST}`, "Content-Type": "application/json" },
      });
      expect([404, 405]).toContain(res.status);
    }
  });

  it("帶 ?name=x 與不帶時回應相同，docker 參數也相同", async () => {
    const a = make();
    const b = make();
    const r1 = await (await get(a.app, "/api/tasks/7/containers")).text();
    const r2 = await (await get(b.app, "/api/tasks/7/containers?name=x&id=" + ID)).text();
    expect(r2).toBe(r1);
    expect(b.calls).toEqual(a.calls);
  });

  it("只用路徑裡的編號問 docker", async () => {
    const { app, calls } = make();
    await get(app, "/api/tasks/42/containers");
    expect(calls[0]).toContain("label=fac.task=42");
  });

  it("沒呼叫 events", async () => {
    const send = vi.fn();
    const events = new Proxy({}, { get: () => send }) as unknown as AppOptions["events"];
    const { app } = make({ events });
    await get(app, "/api/tasks/7/containers");
    expect(send).not.toHaveBeenCalled();
  });

  it("回應 JSON 裡找不到容器 id", async () => {
    const inspect = [
      {
        Id: ID,
        Name: "/fac-實作-7-010203",
        Config: { Labels: { "fac.task": "7", "fac.skill": "fac-implement" } },
        State: { Status: "running", ExitCode: 0, StartedAt: "2026-01-01T00:30:00.000000000Z" },
      },
    ];
    const run: DockerRun = async (args) => {
      if (args[0] === "ps") return { stdout: ID + "\n", stderr: "", code: 0 };
      if (args[0] === "inspect") return { stdout: JSON.stringify(inspect), stderr: "", code: 0 };
      return { stdout: "2026-01-01T00:59:00.000000000Z hello\n", stderr: "", code: 0 };
    };
    const { app } = make({ docker: run });
    const res = await get(app, "/api/tasks/7/containers");
    const text = await res.text();
    expect(text).not.toContain(ID);
    const body = JSON.parse(text);
    expect(body.containers).toHaveLength(1);
    expect(body.containers[0].elapsed_s).toBe(1800);
  });
});

describe("seed 模式", () => {
  const seedOpts = (dir: string) => ({ source: "seed" as const, seedDir: dir });

  it("假的 DockerRun 被呼叫 0 次", async () => {
    const dir = seedDir({ "7": { status: "ok", containers: [] } });
    const { app, run } = make(seedOpts(dir));
    const res = await get(app, "/api/tasks/7/containers");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", containers: [] });
    expect(run).not.toHaveBeenCalled();
  });

  it("seed/containers.json 不存在：200 加 unreadable 加「初始資料讀不到」", async () => {
    const { app, run } = make(seedOpts(seedDir()));
    const res = await get(app, "/api/tasks/7/containers");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "unreadable", reason: "初始資料讀不到" });
    expect(run).not.toHaveBeenCalled();
  });

  it("檔案壞掉：unreadable 加「初始資料讀不到」", async () => {
    const { app } = make(seedOpts(seedDir("{不是 json")));
    expect(await (await get(app, "/api/tasks/7/containers")).json()).toEqual({
      status: "unreadable",
      reason: "初始資料讀不到",
    });
  });

  it("沒有這筆任務的鍵：ok 加空清單", async () => {
    const { app } = make(seedOpts(seedDir({ "8": { status: "ok", containers: [] } })));
    expect(await (await get(app, "/api/tasks/7/containers")).json()).toEqual({ status: "ok", containers: [] });
  });

  it("內容含像憑證的字串時回應裡已遮；原樣的文字不動", async () => {
    const token = "ghp_" + "A1b2C3d4E5f6G7h8I9j0K1l2";
    const dir = seedDir({
      "7": {
        status: "ok",
        containers: [
          {
            name: "fac-實作-7-010203",
            skill: "fac-implement",
            station: "implement",
            state: "running",
            started_at: "2026-01-01T00:30:00.000Z",
            elapsed_s: 99999,
            log: {
              status: "ok",
              lines: [
                { at: null, text: `GH_TOKEN=${token}` },
                { at: null, text: "<script>alert(1)</script>" },
              ],
              total: 2,
              total_exceeds: false,
            },
          },
          {
            name: "fac-審查-7-010204",
            skill: "fac-review",
            station: "review",
            state: "failed",
            started_at: null,
            elapsed_s: null,
            log: { status: "unreadable", reason: `Authorization: Bearer ${token}` },
          },
        ],
      },
    });
    const { app } = make(seedOpts(dir));
    const text = await (await get(app, "/api/tasks/7/containers")).text();
    expect(text).not.toContain(token);
    const body = JSON.parse(text);
    expect(body.containers[0].log.lines[0].text).toBe("GH_TOKEN=[已遮]");
    expect(body.containers[0].log.lines[1].text).toBe("<script>alert(1)</script>");
    expect(body.containers[1].log.reason).not.toContain(token);
  });

  it("elapsed_s 用 now 算，同一個 now 兩次相同", async () => {
    const dir = seedDir({
      "7": {
        status: "ok",
        containers: [
          {
            name: "x",
            skill: null,
            station: null,
            state: "running",
            started_at: "2026-01-01T00:30:00.000Z",
            elapsed_s: 5,
            log: { status: "ok", lines: [], total: 0, total_exceeds: false },
          },
        ],
      },
    });
    const { app } = make(seedOpts(dir));
    const a = await (await get(app, "/api/tasks/7/containers")).json();
    const b = await (await get(app, "/api/tasks/7/containers")).json();
    expect(a.containers[0].elapsed_s).toBe(1800);
    expect(b).toEqual(a);
  });
});
