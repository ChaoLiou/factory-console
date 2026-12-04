import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = join(ROOT, "scripts", "seed-verify.mjs");

const run = (seedDir) =>
  spawnSync(process.execPath, seedDir ? [SCRIPT, seedDir] : [SCRIPT], { cwd: ROOT, encoding: "utf8" });

function copySeed() {
  const dir = mkdtempSync(join(tmpdir(), "seed-"));
  cpSync(join(ROOT, "seed"), dir, { recursive: true });
  return dir;
}

function edit(dir, file, fn) {
  const p = join(dir, file);
  writeFileSync(p, JSON.stringify(fn(JSON.parse(readFileSync(p, "utf8"))), null, 2));
}

describe("seed-verify", () => {
  it("真的 seed/ 通過", () => {
    const r = run();
    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
  });

  it("刪掉帶兩個狀態標籤的那一筆就失敗", () => {
    const dir = copySeed();
    try {
      edit(dir, "issues.json", (d) => {
        d.issues = d.issues.filter((i) => i.labels.filter((l) => /^fac-(?!kind-)/.test(l)).length < 2);
        return d;
      });
      const r = run(dir);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("兩個狀態標籤");
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it("沒有走過表外的路的任務就失敗", () => {
    const dir = copySeed();
    try {
      edit(dir, "issues.json", (d) => {
        d.issues = d.issues.filter((i) => i.number !== 115);
        return d;
      });
      const r = run(dir);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("表外的路");
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it("缺一個狀態標籤就失敗", () => {
    const dir = copySeed();
    try {
      edit(dir, "issues.json", (d) => {
        d.issues = d.issues.filter((i) => !i.labels.includes("fac-wont-do"));
        return d;
      });
      const r = run(dir);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("fac-wont-do");
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it("證據 commit 全部都算數（沒有過期的）就失敗", () => {
    const dir = copySeed();
    try {
      edit(dir, "pulls.json", (d) => {
        for (const p of d.pulls)
          p.comments = p.comments.map((c) => ({ ...c, body: c.body.replace(/證據 — [0-9a-f]{7}/, `證據 — ${p.head_sha.slice(0, 7)}`) }));
        return d;
      });
      const r = run(dir);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("過期");
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it("任務標題不是合成的就失敗", () => {
    const dir = copySeed();
    try {
      edit(dir, "issues.json", (d) => {
        d.issues[0].title = "#4 B1：server 骨架與設定";
        return d;
      });
      const r = run(dir);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("合成");
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  // 關係的五種情況：拿掉一種，要失敗並指出缺哪一種。
  const relationCases = [
    ["有子任務的父任務", (i) => (i.relations?.sub_issues ?? []).length > 0],
    ["被還開著的任務擋住", (i, all) => (i.relations?.blocked_by ?? []).some((n) => all.find((x) => x.number === n)?.state === "open")],
    ["擋住者全部已關掉", (i, all) => {
      const b = i.relations?.blocked_by ?? [];
      return b.length > 0 && b.every((n) => all.find((x) => x.number === n)?.state === "closed");
    }],
    ["被別的任務提到", (i) => (i.relations?.mentioned_by ?? []).length > 0],
  ];
  for (const [name, has] of relationCases) {
    it(`缺「${name}」就失敗並指出`, () => {
      const dir = copySeed();
      try {
        edit(dir, "issues.json", (d) => {
          for (const i of d.issues) if (has(i, d.issues)) delete i.relations;
          return d;
        });
        const r = run(dir);
        expect(r.status).toBe(1);
        expect(r.stderr).toContain(name);
      } finally {
        rmSync(dir, { recursive: true });
      }
    });
  }

  it("缺「沒有任何關係」就失敗並指出", () => {
    const dir = copySeed();
    try {
      edit(dir, "issues.json", (d) => {
        d.issues.forEach((i, k) => {
          i.relations = { ...(i.relations ?? {}), mentioned_by: [...(i.relations?.mentioned_by ?? []), d.issues[(k + 1) % d.issues.length].number] };
        });
        return d;
      });
      const r = run(dir);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("沒有任何關係");
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  // Requirement 11：預覽的初始資料涵蓋。每一項拿掉就失敗，訊息寫出缺哪一項。
  const STATUS = /^fac-(?!kind-)/;
  const dropIssues = (numbers) => (d) => {
    d.issues = d.issues.filter((i) => !numbers.includes(i.number));
    return d;
  };
  const failsWith = (mutate, expected, file = "issues.json") => {
    const dir = copySeed();
    try {
      edit(dir, file, mutate);
      const r = run(dir);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain(expected);
      return r;
    } finally {
      rmSync(dir, { recursive: true });
    }
  };

  const coverage = [
    ["上排（關卡）沒有任務", dropIssues([103, 109, 110, 114, 124])],
    ["中排（站）沒有任務", (d) => {
      d.issues = d.issues.filter((i) => ["fac-needs-info", "fac-needs-decision", "fac-wont-do", "fac-needs-spec", "fac-review-flagged", "fac-evidence"].some((l) => i.labels.includes(l)) || i.labels.includes("ui-branch"));
      return d;
    }],
    ["下排（等廠主補話或決定）沒有任務", dropIssues([104, 105, 106])],
    ["實作框的任務不到 7 筆", dropIssues([120, 121, 122])],
    ["沒有規格關卡等廠主的任務", dropIssues([103, 114])],
    ["沒有審查關卡等廠主的任務", dropIssues([109])],
    ["沒有驗證關卡等廠主的任務", dropIssues([110])],
    ["沒有補資訊等廠主的任務", dropIssues([104])],
    ["沒有畫面分支等廠主的任務", dropIssues([124])],
    ["沒有等超過一天的 waiting", dropIssues([103, 104, 105, 106, 109, 110, 114])],
  ];
  for (const [message, mutate] of coverage) {
    it(`缺「${message}」就失敗並指出`, () => {
      failsWith(mutate, message);
    });
  }

  it("沒有等 4 小時到一天的 waiting 就失敗，而且只指出這一項", () => {
    const r = failsWith((d) => {
      for (const i of d.issues) for (const e of i.timeline) if (e.label === "ui-branch") e.at = "2026-01-02T00:00:00Z";
      return d;
    }, "沒有等 4 小時到一天的 waiting");
    expect(r.stderr).not.toContain("沒有等超過一天的 waiting");
  });

  it("沒有跑中的任務就失敗", () => {
    failsWith(() => ({}), "沒有跑中的任務", "dispatch-state.json");
  });

  it("沒有排隊的任務就失敗", () => {
    // 每一筆只有一個狀態標籤的任務都當成跑中（規格站的簽名比較長，那兩筆本來就在等廠主）。
    const dir = copySeed();
    try {
      const issues = JSON.parse(readFileSync(join(dir, "issues.json"), "utf8")).issues;
      const state = {};
      for (const i of issues) {
        const s = i.labels.filter((l) => STATUS.test(l));
        if (s.length === 1 && s[0] !== "fac-needs-spec") state[i.number] = s[0];
      }
      writeFileSync(join(dir, "dispatch-state.json"), JSON.stringify(state));
      const r = run(dir);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("沒有排隊的任務");
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it("派工結果讓跑中的任務變成沒在跑：結果的簽名等於現在的簽名就不算跑中", () => {
    failsWith((d) => ({ ...d, 102: { signature: "fac-ready", result: "advanced" } }), "沒有跑中的任務", "dispatch-outcome.json");
  });

  it("seed/now.txt 不是 ISO 8601 就失敗並寫出檔名", () => {
    const dir = copySeed();
    try {
      writeFileSync(join(dir, "now.txt"), "abc\n");
      const r = run(dir);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("now.txt");
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it("只有一種派工簽名格式就失敗", () => {
    const dir = copySeed();
    try {
      edit(dir, "dispatch-state.json", (d) => Object.fromEntries(Object.entries(d).filter(([, v]) => !v.includes("|"))));
      const r = run(dir);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("簽名");
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
});
