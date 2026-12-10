import { spawn } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import { readTextCached } from "../local/fs-cache.ts";
import { join } from "node:path";
import type { DispatchRun } from "../../shared/model.ts";
import type { Source } from "../config.ts";

export type StartResult = { ok: true } | { ok: false; error: string };

export interface DispatchRunner {
  state(): DispatchRun;
  start(): StartResult;
}

const JOB_LINE = /^#(\d+)\s+(\S+)\s+→\s+(\S+)/;

// `#<編號> <標籤> → <skill>` 是一筆派工。其他行原樣放進 others。
export function parseDispatchOutput(stdout: string): Pick<DispatchRun, "jobs" | "others"> {
  const jobs: DispatchRun["jobs"] = [];
  const others: string[] = [];
  for (const line of stdout.split("\n")) {
    if (line === "") continue;
    const m = JOB_LINE.exec(line);
    if (m) jobs.push({ issue: Number(m[1]), label: m[2]!, skill: m[3]! });
    else others.push(line);
  }
  return { jobs, others };
}

const EMPTY: DispatchRun = { running: false, jobs: [], others: [], stdout: "", stderr: "" };

// 只傳必要的：PATH、HOME、LANG 與 FAC_ 開頭的。不整包繼承 server 的環境。
export function childEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = {};
  for (const [k, v] of Object.entries(env)) {
    if (v === undefined) continue;
    if (k === "PATH" || k === "HOME" || k === "LANG" || k.startsWith("FAC_")) out[k] = v;
  }
  return out;
}

function pidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    // EPERM：pid 在，只是不是我們的。
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}

// 它叫派工，派工會起會寫 code 的工人。
// 「正在跑」記在記憶體，另外寫 .factory/dispatch.lock（內容是子程序的 pid），
// 讓 server 重開、或另一個 server 也看得到。上一輪輸出只放記憶體。
export function createDispatchRunner(opts: { source: Source; localPath: string }): DispatchRunner {
  let running = false;
  let last: DispatchRun = EMPTY;
  const lockPath = join(opts.localPath, ".factory", "dispatch.lock");

  // 鎖檔案的 pid 還活著 → true。pid 不在了（或內容壞了）→ 刪掉鎖檔案，回 false。
  const lockHeld = (): boolean => {
    let text: string;
    try {
      text = readTextCached(lockPath);
    } catch {
      return false;
    }
    const pid = Number(text.trim());
    if (Number.isInteger(pid) && pid > 0 && pidAlive(pid)) return true;
    rmSync(lockPath, { force: true });
    return false;
  };
  const busy = (): boolean => running || lockHeld();

  // server 啟動時就看一次，清掉上一次留下的過期鎖檔案。
  if (opts.source !== "seed") lockHeld();

  return {
    state: () => ({ ...last, running: opts.source === "seed" ? false : busy() }),
    start() {
      if (opts.source === "seed") return { ok: false, error: "預覽不跑派工" };
      if (busy()) return { ok: false, error: "上一輪派工還沒跑完" };
      running = true;
      let stdout = "";
      let stderr = "";
      let settled = false;
      const finish = (): void => {
        if (settled) return;
        settled = true;
        last = { running: false, ...parseDispatchOutput(stdout), stdout, stderr };
        running = false;
        rmSync(lockPath, { force: true });
      };
      // 環境只傳必要的，不加憑證。不帶任務編號。
      const child = spawn("python3", [".factory/dispatch.py", "run"], {
        cwd: opts.localPath,
        env: childEnv(process.env),
        stdio: ["ignore", "pipe", "pipe"],
      });
      if (child.pid !== undefined) {
        try {
          writeFileSync(lockPath, String(child.pid));
        } catch {
          // 寫不了鎖檔案就只剩記憶體的旗標。
        }
      }
      child.stdout.setEncoding("utf8").on("data", (d: string) => (stdout += d));
      child.stderr.setEncoding("utf8").on("data", (d: string) => (stderr += d));
      child.once("error", (e) => {
        stderr += `起不了派工：${e.message}\n`;
        finish();
      });
      child.once("close", finish);
      return { ok: true };
    },
  };
}
