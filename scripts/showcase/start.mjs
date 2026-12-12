// 預覽起展示版的入口。有 build:showcase 就建、建好就背景起 serve.mjs。
// 任何一步失敗都印原因並退出 0：up_command 用 && 串，非零會讓一般預覽跟著起不來。
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, openSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SERVE = join(dirname(fileURLToPath(import.meta.url)), "serve.mjs");
const LOG = ".factory/tmp/preview.log";
const WAIT_MS = 10_000;
const port = Number(process.env.SHOWCASE_PORT ?? 4871);

function skip(reason) {
  console.log(`展示版：${reason}`);
  process.exit(0);
}

async function main() {
  let scripts;
  try {
    scripts = JSON.parse(readFileSync("package.json", "utf8")).scripts ?? {};
  } catch (err) {
    return skip(`讀不到 package.json，跳過（${err.message}）`);
  }
  if (!scripts["build:showcase"]) return skip("沒有展示版，跳過");

  const build = spawnSync("npm", ["run", "build:showcase"], { stdio: "inherit" });
  if (build.status !== 0) {
    return skip(`展示版建置失敗，退出碼 ${build.status ?? build.signal ?? build.error?.message}`);
  }
  if (!existsSync("dist/showcase/index.html")) return skip("建置完了但 dist/showcase/index.html 不在，跳過");

  let child;
  let exited = false;
  try {
    mkdirSync(dirname(LOG), { recursive: true });
    const fd = openSync(LOG, "a");
    child = spawn(process.execPath, [SERVE], { stdio: ["ignore", fd, fd], env: process.env });
    child.on("exit", () => {
      exited = true;
    });
    child.on("error", (err) => {
      exited = true;
      console.log(`展示版：伺服器起不來（${err.message}）`);
    });
    child.unref();
  } catch (err) {
    return skip(`伺服器起不來（${err.message}）`);
  }

  const deadline = Date.now() + WAIT_MS;
  while (Date.now() < deadline && !exited) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(1000) });
      if (res.ok) return skip(`伺服器在 ${port} 回應了`);
    } catch {
      // 還沒起來，再等
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  return skip(exited ? "伺服器在回應之前就結束了，原因見 log" : `等了 ${WAIT_MS / 1000} 秒 ${port} 沒有回應`);
}

main().catch((err) => skip(`未預期的錯誤（${err.message}）`));
