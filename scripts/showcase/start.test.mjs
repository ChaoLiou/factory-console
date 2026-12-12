import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const START = fileURLToPath(new URL("./start.mjs", import.meta.url));
const BUILD_OK =
  "node -e \"require('fs').mkdirSync('dist/showcase',{recursive:true});require('fs').writeFileSync('dist/showcase/index.html','<h1>展示版首頁</h1>')\"";
let dir;
let groups = [];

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

// 在自己的行程組裡跑 start.mjs，測試結束整組收掉（serve.mjs 不 detached，會跟著進同一組）
function runStart(port) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [START], {
      cwd: dir,
      // npm 沒有 HOME 會死在 uv_os_homedir（CI 的環境就是這樣），所以給它暫存目錄當 HOME
      env: { PATH: process.env.PATH, HOME: dir, SHOWCASE_PORT: String(port) },
      stdio: ["ignore", "pipe", "pipe"],
      detached: true,
    });
    groups.push(child.pid);
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("exit", (code) => resolve({ code, out }));
  });
}

function listening(port) {
  return new Promise((resolve) => {
    const s = net.connect({ host: "127.0.0.1", port });
    s.on("connect", () => {
      s.destroy();
      resolve(true);
    });
    s.on("error", () => resolve(false));
  });
}

function writePkg(scripts) {
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "tmp", scripts }));
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "fc-start-"));
});

afterEach(() => {
  for (const pid of groups) {
    try {
      process.kill(-pid, "SIGKILL");
    } catch {
      // 已經結束
    }
  }
  groups = [];
  rmSync(dir, { recursive: true, force: true });
});

describe("start.mjs", () => {
  it("沒有 build:showcase：退出 0，沒有起伺服器", async () => {
    writePkg({ build: "true" });
    const port = await freePort();
    const r = await runStart(port);
    expect(r.code).toBe(0);
    expect(r.out).toContain("沒有展示版");
    expect(await listening(port)).toBe(false);
  });

  it("建置失敗：退出 0，沒有起伺服器", async () => {
    writePkg({ "build:showcase": "node -e \"process.exit(3)\"" });
    const port = await freePort();
    const r = await runStart(port);
    expect(r.code).toBe(0);
    expect(r.out).toContain("建置失敗");
    expect(await listening(port)).toBe(false);
  });

  it("建置完缺 index.html：退出 0，沒有起伺服器", async () => {
    writePkg({ "build:showcase": "node -e \"0\"" });
    const port = await freePort();
    const r = await runStart(port);
    expect(r.code).toBe(0);
    expect(r.out).toContain("index.html");
    expect(await listening(port)).toBe(false);
  });

  it("沒有 package.json：退出 0", async () => {
    const r = await runStart(await freePort());
    expect(r.code).toBe(0);
  });

  it("成功：退出 0，埠回應首頁", async () => {
    writePkg({ "build:showcase": BUILD_OK });
    const port = await freePort();
    const r = await runStart(port);
    expect(r.code).toBe(0);
    const res = await fetch(`http://127.0.0.1:${port}/`);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("展示版首頁");
  }, 30000);
});
