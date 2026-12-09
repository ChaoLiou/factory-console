import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseContext } from "./glossary.ts";
import { parseBlockHelp } from "./blockHelp.ts";
import { HIGH_FACTOR, HIGH_MIN_ROUNDS } from "../../shared/trace-rules.ts";

const ROOT = process.cwd();
const text = readFileSync(join(ROOT, "CONTEXT.md"), "utf8");
const help = parseBlockHelp(text);
const status = help.blocks.find((b) => b.name === "狀態");
const ABBREVS = ["多狀態", "多PR", "例外"];
const OLD_WORDS = ["跑中", "多標", "表外"];

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...sourceFiles(p));
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

describe("CONTEXT.md「區塊說明 › 狀態」", () => {
  it("terms 含三個縮寫", () => {
    expect(status).toBeDefined();
    for (const a of ABBREVS) expect(status!.terms).toContain(a);
  });

  it("what 不含「純顯示」與「跑中」", () => {
    expect(status!.what).not.toContain("純顯示");
    expect(status!.what).not.toContain("跑中");
    expect(status!.what).toContain("進行中");
  });

  it("三個縮寫各有名詞條目", () => {
    const terms = parseContext(text).map((e) => e.term);
    for (const a of ABBREVS) expect(terms).toContain(a);
  });

  it("學習順序多一課，body 不是 null，狀態的 learn 指向它", () => {
    expect(help.lessons.length).toBe(20);
    const lesson = help.lessons.find((l) => status!.learn === l.name);
    expect(lesson).toBeDefined();
    expect(lesson!.body).not.toBeNull();
    const names = help.lessons.map((l) => l.name);
    expect(names.indexOf(lesson!.name)).toBeGreaterThan(names.indexOf("待決定") - 1);
  });

  it("CONTEXT.md 找不到「跑中」「多標」「表外」", () => {
    for (const w of OLD_WORDS) expect(text, w).not.toContain(w);
  });

  it("「狀態」說明：站內時間、沒有 log 的算筆數、警示條件", () => {
    const body = text.slice(text.indexOf("#### 狀態"), text.indexOf("#### 待決定"));
    expect(body).toContain("這一站這一輪開始");
    expect(body).toContain("不是整張任務");
    expect(body).toMatch(/沒有 log[^。\n]*筆數[^。\n]*不進/);
    expect(body).toContain("比這一站平常久");
  });

  it("說明裡的倍數與最少輪數等於常數", () => {
    const body = text.slice(text.indexOf("#### 狀態"), text.indexOf("#### 待決定"));
    expect(body).toContain(`${HIGH_FACTOR} 倍`);
    expect(body).toContain(`${HIGH_MIN_ROUNDS} 輪`);
  });

  it("前端原始碼只有縮寫字串，沒有縮寫的意思說明", () => {
    const meanings = ["兩個以上", "不在派工表"];
    for (const f of sourceFiles(join(ROOT, "src/web"))) {
      // 註解不算：只看會進畫面的字串。
      const src = readFileSync(f, "utf8").replace(/^\s*\/\/.*$/gm, "");
      for (const m of meanings) expect(src, `${f} 含「${m}」`).not.toContain(m);
    }
  });
});
