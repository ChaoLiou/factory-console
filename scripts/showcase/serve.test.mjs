import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import { networkInterfaces, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SERVE = fileURLToPath(new URL("./serve.mjs", import.meta.url));
let dir;
let child;

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
    s.on("error", reject);
  });
}

function request(port, method, path) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, method, path }, (res) => {
      let body = "";
      res.on("data", (d) => (body += d));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on("error", reject);
    req.end();
  });
}

async function waitUp(port) {
  for (let i = 0; i < 100; i++) {
    try {
      return await request(port, "GET", "/");
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  throw new Error("伺服器沒有起來");
}

async function start(port) {
  child = spawn(process.execPath, [SERVE], {
    cwd: dir,
    env: { PATH: process.env.PATH, SHOWCASE_PORT: String(port) },
    stdio: "ignore",
  });
  await waitUp(port);
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "fc-serve-"));
  mkdirSync(join(dir, "dist", "showcase"), { recursive: true });
  writeFileSync(join(dir, "dist", "showcase", "index.html"), "<h1>展示版</h1>");
  writeFileSync(join(dir, "secret.txt"), "不可外流");
});

afterEach(() => {
  if (child) child.kill("SIGKILL");
  child = undefined;
  rmSync(dir, { recursive: true, force: true });
});

describe("serve.mjs", () => {
  it("GET 根路徑回 200 與首頁", async () => {
    const port = await freePort();
    await start(port);
    const res = await request(port, "GET", "/");
    expect(res.status).toBe(200);
    expect(res.body).toContain("展示版");
  });

  it("HEAD 回 200", async () => {
    const port = await freePort();
    await start(port);
    expect((await request(port, "HEAD", "/")).status).toBe(200);
  });

  it.each(["POST", "PUT", "DELETE"])("%s 回 405 並帶 Allow", async (method) => {
    const port = await freePort();
    await start(port);
    const res = await request(port, method, "/");
    expect(res.status).toBe(405);
    expect(res.headers.allow).toBe("GET, HEAD");
  });

  it("找不到的路徑回 404", async () => {
    const port = await freePort();
    await start(port);
    expect((await request(port, "GET", "/no-such.html")).status).toBe(404);
  });

  it(".. 路徑拿不到根之外的檔", async () => {
    const port = await freePort();
    await start(port);
    for (const path of ["/../../secret.txt", "/..%2f..%2fsecret.txt", "/%2e%2e/%2e%2e/secret.txt"]) {
      const res = await request(port, "GET", path);
      expect(res.body).not.toContain("不可外流");
      expect([400, 404]).toContain(res.status);
    }
  });

  it("只綁 127.0.0.1：別的網卡位址連不上", async () => {
    const port = await freePort();
    await start(port);
    const other = Object.values(networkInterfaces())
      .flat()
      .find((i) => i && i.family === "IPv4" && !i.internal);
    if (!other) return;
    const refused = await new Promise((resolve) => {
      const s = net.connect({ host: other.address, port, timeout: 1000 });
      s.on("connect", () => {
        s.destroy();
        resolve(false);
      });
      s.on("error", () => resolve(true));
      s.on("timeout", () => {
        s.destroy();
        resolve(true);
      });
    });
    expect(refused).toBe(true);
  });

  it("根目錄不存在時非零退出", () => {
    rmSync(join(dir, "dist"), { recursive: true, force: true });
    const r = spawnSync(process.execPath, [SERVE], {
      cwd: dir,
      env: { PATH: process.env.PATH },
      encoding: "utf8",
      timeout: 10000,
    });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain("dist/showcase");
  });

  it("SHOWCASE_PORT=4870 非零退出", () => {
    const r = spawnSync(process.execPath, [SERVE], {
      cwd: dir,
      env: { PATH: process.env.PATH, SHOWCASE_PORT: "4870" },
      encoding: "utf8",
      timeout: 10000,
    });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain("4870");
  });

  it("埠被占用時非零退出", async () => {
    const port = await freePort();
    const blocker = net.createServer();
    await new Promise((r) => blocker.listen(port, "127.0.0.1", r));
    try {
      const r = spawnSync(process.execPath, [SERVE], {
        cwd: dir,
        env: { PATH: process.env.PATH, SHOWCASE_PORT: String(port) },
        encoding: "utf8",
        timeout: 10000,
      });
      expect(r.status).not.toBe(0);
    } finally {
      blocker.close();
    }
  });
});
