// 測試工具：起 seed 模式的控制台，產出一份樣本快照到固定目錄，給展示版前端建置與驗證用。
// 用法：npm run showcase:seed（要先 npm run build）。輸出在 .factory/tmp/showcase-seed。
// 它只連自己起的那個 seed 控制台，不碰生產、不發布。
// 埠向系統要一個空的，不用 4870（廠主本機的生產控制台在那）。讀之前先確認 /api/console 的 source 是 seed。
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { homedir, userInfo } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runSnapshot } from "./snapshot.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const SEED_SNAPSHOT_DIR = join(root, ".factory", "tmp", "showcase-seed");
// 快照裡不要有 repo 這台機器的路徑，所以代稱照一般規則改寫。
// 帳號名稱用到才取。讀不到（例如容器裡的 uid 沒有 passwd 項目）就退回 USER，再沒有就不改寫帳號這一項。
export function makeCtx({ getUserInfo = userInfo, env = process.env } = {}) {
  let user;
  try {
    user = getUserInfo().username;
  } catch {
    user = env.USER;
  }
  return { home: homedir(), user: user || undefined, factory: root };
}

// 向系統要一個空埠。
export function freePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

// 連到的不是 seed 控制台就丟錯。連不上回 null（還沒起來）。
export async function checkSeed(base) {
  let res;
  try {
    res = await fetch(`${base}/api/console`);
  } catch {
    return null;
  }
  let info;
  try {
    info = await res.json();
  } catch {
    throw new Error(`${base} 連到的不是 seed 控制台（/api/console 回的不是 JSON）`);
  }
  if (!res.ok || info?.source !== "seed") {
    throw new Error(`${base} 連到的不是 seed 控制台（source 是 ${JSON.stringify(info?.source ?? null)}）`);
  }
  return info;
}

async function waitSeed(base, child, timeoutMs) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    if (child.exited) throw new Error("seed 控制台起不來就結束了（埠可能被占用）");
    if (await checkSeed(base)) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("seed 控制台 15 秒內沒起來");
}

// 預設的起法：用設定檔把埠交給 seed 控制台。
export function spawnSeedConsole({ port, configFile }) {
  const entry = join(root, "dist", "server", "main.js");
  if (!existsSync(entry)) throw new Error("找不到 dist/server/main.js。先 npm run build。");
  mkdirSync(dirname(configFile), { recursive: true });
  writeFileSync(configFile, JSON.stringify({ source: "seed", port }));
  const child = spawn("node", [entry], {
    cwd: root,
    env: { ...process.env, CONSOLE_SOURCE: "seed", CONSOLE_CONFIG: configFile },
    stdio: "ignore",
  });
  child.exited = false;
  child.once("exit", () => {
    child.exited = true;
  });
  return child;
}

// 回傳 runSnapshot 的結果。失敗就丟錯，輸出目錄不會被寫。
export async function buildSeedSnapshot({ port, outDir = SEED_SNAPSHOT_DIR, spawnConsole = spawnSeedConsole, timeoutMs = 15000, ctx = makeCtx() } = {}) {
  const p = port ?? (await freePort());
  const base = `http://127.0.0.1:${p}`;
  const configFile = join(root, ".factory", "tmp", `showcase-seed-${p}.json`);
  const child = spawnConsole({ port: p, configFile });
  try {
    await waitSeed(base, child, timeoutMs);
    return await runSnapshot({ base, ctx, outDir });
  } finally {
    child.kill();
    rmSync(configFile, { force: true });
  }
}

async function main() {
  let code = 0;
  try {
    const r = await buildSeedSnapshot();
    if (r.status === "scan-hit") {
      for (const line of r.log) console.error(line);
      code = 1;
    } else {
      console.log(`樣本快照在 ${SEED_SNAPSHOT_DIR}（${Object.keys(r.manifest.files).length} 個檔，${r.requests} 個請求）`);
    }
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    code = 1;
  }
  process.exit(code);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
