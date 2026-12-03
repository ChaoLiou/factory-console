import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createDispatchRunner, parseDispatchOutput, type DispatchRunner } from "./run.ts";

// 一支假的 dispatch.py 放在暫存的 local_path 底下。
function fakeFactory(script: string): string {
  const dir = mkdtempSync(join(tmpdir(), "dispatch-"));
  mkdirSync(join(dir, ".factory"));
  writeFileSync(join(dir, ".factory", "dispatch.py"), script);
  return dir;
}

async function untilDone(r: DispatchRunner): Promise<void> {
  for (let i = 0; i < 200 && r.state().running; i++) await new Promise((res) => setTimeout(res, 25));
  expect(r.state().running).toBe(false);
}

describe("parseDispatchOutput", () => {
  it("#7 fac-ready → fac-implement 解析成一筆派工，已經派過那一行原樣留在其他行", () => {
    const out = [
      "#7     fac-ready              → fac-implement  簡單",
      "#9     fac-in-pr              已經派過了，跳過。fac-review",
      "排程   每週一",
    ].join("\n");
    const { jobs, others } = parseDispatchOutput(out);
    expect(jobs).toEqual([{ issue: 7, label: "fac-ready", skill: "fac-implement" }]);
    expect(others).toContain("#9     fac-in-pr              已經派過了，跳過。fac-review");
    expect(others).toContain("排程   每週一");
    expect(others.some((l) => l.includes("→"))).toBe(false);
  });

  it("解析不了的行原樣保留，不丟", () => {
    const { jobs, others } = parseDispatchOutput("亂七八糟\n#x → y");
    expect(jobs).toEqual([]);
    expect(others).toEqual(["亂七八糟", "#x → y"]);
  });
});

describe("createDispatchRunner", () => {
  it("在 local_path 底下跑 python3 .factory/dispatch.py run，不帶任務編號", async () => {
    const dir = fakeFactory(
      [
        "import sys, os",
        "print('argv=' + ' '.join(sys.argv[1:]))",
        "print('cwd=' + os.getcwd())",
        "print('#7     fac-ready              → fac-implement  簡單')",
        "print('oops', file=sys.stderr)",
      ].join("\n"),
    );
    const r = createDispatchRunner({ source: "github", localPath: dir });
    expect(r.start()).toEqual({ ok: true });
    await untilDone(r);
    const s = r.state();
    expect(s.stdout).toContain("argv=run\n");
    expect(s.stdout).toContain(`cwd=${dir}`);
    expect(s.jobs).toEqual([{ issue: 7, label: "fac-ready", skill: "fac-implement" }]);
    expect(s.stderr).toBe("oops\n");
  });

  it("第二次 POST 在第一次跑完前回失敗，跑完之後可以再跑", async () => {
    const dir = fakeFactory("import time\ntime.sleep(0.6)\nprint('done')");
    const r = createDispatchRunner({ source: "github", localPath: dir });
    expect(r.start()).toEqual({ ok: true });
    expect(r.state().running).toBe(true);
    const second = r.start();
    expect(second.ok).toBe(false);
    await untilDone(r);
    expect(r.state().stdout).toContain("done");
    expect(r.start()).toEqual({ ok: true });
    await untilDone(r);
  });

  it("子程序的環境只有 PATH、HOME、LANG 與 FAC_ 開頭的，沒有其他鍵", async () => {
    const dir = fakeFactory("import os\nfor k, v in os.environ.items():\n    print(k + '=' + v)");
    const saved = { ...process.env };
    process.env.GH_TOKEN = "ghp_secret";
    process.env.GITHUB_TOKEN = "gho_secret";
    process.env.SOME_OTHER = "x";
    process.env.FAC_SOMETHING = "yes";
    try {
      const r = createDispatchRunner({ source: "github", localPath: dir });
      r.start();
      await untilDone(r);
      const keys = r
        .state()
        .stdout.split("\n")
        .filter((l) => l.includes("="))
        .map((l) => l.split("=")[0]!);
      // python 在 C locale 下自己會補 LC_CTYPE，那不是我們傳的。
      const unexpected = keys.filter((k) => !/^(PATH|HOME|LANG|FAC_.*|LC_CTYPE)$/.test(k));
      expect(unexpected).toEqual([]);
      expect(keys).toContain("FAC_SOMETHING");
      expect(keys).toContain("PATH");
      expect(r.state().stdout).not.toContain("secret");
    } finally {
      for (const k of ["GH_TOKEN", "GITHUB_TOKEN", "SOME_OTHER", "FAC_SOMETHING"]) {
        if (k in saved) process.env[k] = saved[k];
        else delete process.env[k];
      }
    }
  });

  it("鎖檔案在而且 pid 還活著 → 拒絕，狀態是正在跑", () => {
    const dir = fakeFactory("print('x')");
    writeFileSync(join(dir, ".factory", "dispatch.lock"), String(process.pid));
    const r = createDispatchRunner({ source: "github", localPath: dir });
    expect(r.state().running).toBe(true);
    const res = r.start();
    expect(res.ok).toBe(false);
    expect(existsSync(join(dir, ".factory", "dispatch.lock"))).toBe(true);
  });

  it("鎖檔案在但 pid 不在了 → 清掉並允許", async () => {
    const dir = fakeFactory("print('x')");
    const dead = spawnSync("true").pid!;
    const lock = join(dir, ".factory", "dispatch.lock");
    writeFileSync(lock, String(dead));
    const r = createDispatchRunner({ source: "github", localPath: dir });
    // server 啟動（建立 runner）時就清掉。
    expect(existsSync(lock)).toBe(false);
    expect(r.state().running).toBe(false);
    // 按鈕時也看：啟動之後才冒出來的過期鎖檔案。
    writeFileSync(lock, String(dead));
    expect(r.start()).toEqual({ ok: true });
    await untilDone(r);
  });

  it("跑的時候鎖檔案寫子程序的 pid，跑完刪掉", async () => {
    const dir = fakeFactory("import time\ntime.sleep(0.5)");
    const lock = join(dir, ".factory", "dispatch.lock");
    const r = createDispatchRunner({ source: "github", localPath: dir });
    r.start();
    expect(Number(readFileSync(lock, "utf8"))).toBeGreaterThan(0);
    await untilDone(r);
    expect(existsSync(lock)).toBe(false);
  });

  it("seed 模式不起子程序，回「預覽不跑派工」", async () => {
    // 指到一個不存在的目錄：真的起了子程序就會留下錯誤輸出。
    const r = createDispatchRunner({ source: "seed", localPath: "/nonexistent-dir" });
    const res = r.start();
    expect(res).toEqual({ ok: false, error: "預覽不跑派工" });
    expect(r.state()).toEqual({ running: false, jobs: [], others: [], stdout: "", stderr: "" });
  });

  it("起不起來時清掉旗標，錯誤寫進錯誤輸出", async () => {
    const r = createDispatchRunner({ source: "github", localPath: "/nonexistent-dir" });
    r.start();
    await untilDone(r);
    expect(r.state().stderr).not.toBe("");
    expect(r.start()).toEqual({ ok: true });
    await untilDone(r);
  });
});
