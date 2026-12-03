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
