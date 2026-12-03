import { spawn } from "node:child_process";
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

// 只叫派工，不叫工人。旗標與上一輪輸出只放記憶體，server 重開就沒了。
export function createDispatchRunner(opts: { source: Source; localPath: string }): DispatchRunner {
  let running = false;
  let last: DispatchRun = EMPTY;

  return {
    state: () => ({ ...last, running }),
    start() {
      if (opts.source === "seed") return { ok: false, error: "預覽不跑派工" };
      if (running) return { ok: false, error: "上一輪派工還沒跑完" };
      running = true;
      let stdout = "";
      let stderr = "";
      let settled = false;
      const finish = (): void => {
        if (settled) return;
        settled = true;
        last = { running: false, ...parseDispatchOutput(stdout), stdout, stderr };
        running = false;
      };
      // 環境變數照 server 自己的，不加任何東西。不帶任務編號。
      const child = spawn("python3", [".factory/dispatch.py", "run"], {
        cwd: opts.localPath,
        stdio: ["ignore", "pipe", "pipe"],
      });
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
