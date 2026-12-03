import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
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

  it("子程序的環境變數照 server 自己的，不多出憑證", async () => {
    const dir = fakeFactory("import os\nfor k, v in os.environ.items():\n    print(k + '=' + v)");
    const before = { ...process.env };
    const r = createDispatchRunner({ source: "github", localPath: dir });
    r.start();
    await untilDone(r);
    const lines = new Set(r.state().stdout.split("\n"));
    expect(lines.has("PATH=" + (before.PATH ?? ""))).toBe(true);
    expect([...lines].some((l) => /ghp_|gho_|github_pat_|GH_TOKEN|GITHUB_TOKEN/.test(l) && !(l.split("=")[0]! in before))).toBe(false);
    // 子程序看到的鍵不比 server 多（python 自己加的 LC_CTYPE 之類除外）。
    const extra = [...lines].map((l) => l.split("=")[0]!).filter((k) => k && !(k in before) && /TOKEN|KEY|SECRET|CRED/i.test(k));
    expect(extra).toEqual([]);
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
