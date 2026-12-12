// 測試工具：起 seed 模式的控制台，產出一份樣本快照到固定目錄，給展示版前端建置與驗證用。
// 用法：npm run showcase:seed（要先 npm run build）。輸出在 .factory/tmp/showcase-seed。
// 它只連自己起的那個 seed 控制台（127.0.0.1:4870），不碰生產、不發布。
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir, userInfo } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_BASE } from "./allowlist.mjs";
import { runSnapshot } from "./snapshot.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const SEED_SNAPSHOT_DIR = join(root, ".factory", "tmp", "showcase-seed");
// 快照裡不要有 repo 這台機器的路徑，所以代稱照一般規則改寫。
const ctx = { home: homedir(), user: userInfo().username, factory: root };

async function waitUp(timeoutMs) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    try {
      const res = await fetch(`${DEFAULT_BASE}/api/console`);
      if (res.ok) return;
    } catch {
      // 還沒起來
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("seed 控制台 15 秒內沒起來");
}

async function main() {
  const entry = join(root, "dist", "server", "main.js");
  if (!existsSync(entry)) {
    console.error("找不到 dist/server/main.js。先 npm run build。");
    process.exit(2);
  }
  const child = spawn("node", [entry], {
    cwd: root,
    env: { ...process.env, CONSOLE_SOURCE: "seed" },
    stdio: "ignore",
  });
  let code = 0;
  try {
    await waitUp(15000);
    const r = await runSnapshot({ base: DEFAULT_BASE, ctx, outDir: SEED_SNAPSHOT_DIR });
    if (r.status === "scan-hit") {
      for (const line of r.log) console.error(line);
      code = 1;
    } else {
      console.log(`樣本快照在 ${SEED_SNAPSHOT_DIR}（${Object.keys(r.manifest.files).length} 個檔，${r.requests} 個請求）`);
    }
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    code = 1;
  } finally {
    child.kill();
  }
  process.exit(code);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
