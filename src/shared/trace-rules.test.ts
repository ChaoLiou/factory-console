import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FAIL_REPEAT_MIN, HIGH_FACTOR, HIGH_MIN_ROUNDS, highRule, repeatedFailureRule } from "./trace-rules.ts";

describe("trace-rules", () => {
  it("門檻常數是廠主定的值", () => {
    expect(FAIL_REPEAT_MIN).toBe(2);
    expect(HIGH_FACTOR).toBe(2);
    expect(HIGH_MIN_ROUNDS).toBe(3);
  });

  it("規則說明含常數的數字", () => {
    expect(repeatedFailureRule()).toContain(String(FAIL_REPEAT_MIN));
    expect(highRule()).toContain(String(HIGH_FACTOR));
    expect(highRule()).toContain(String(HIGH_MIN_ROUNDS));
  });

  it("常數改成別的值，說明裡的數字跟著變", () => {
    expect(repeatedFailureRule({ FAIL_REPEAT_MIN: 7 })).toContain("7");
    expect(repeatedFailureRule({ FAIL_REPEAT_MIN: 7 })).not.toBe(repeatedFailureRule());
    const t = highRule({ HIGH_FACTOR: 11, HIGH_MIN_ROUNDS: 13 });
    expect(t).toContain("11");
    expect(t).toContain("13");
    expect(t).not.toMatch(/(?<!\d)[23](?!\d)/);
  });

  it("偏高的說明寫 token 或時間，不提費用", () => {
    expect(highRule()).toContain("token");
    expect(highRule()).toContain("時間");
    expect(highRule()).not.toContain("費用");
  });

  it("原始碼裡規則說明沒有手寫的 2 或 3", () => {
    const src = readFileSync(new URL("./trace-rules.ts", import.meta.url), "utf8");
    const templates = src.match(/`[^`]*`/g) ?? [];
    expect(templates.length).toBeGreaterThan(0);
    for (const t of templates) expect(t.replace(/\$\{[^}]*\}/g, "")).not.toMatch(/[23]/);
    const strings = src.match(/"[^"\n]*"/g) ?? [];
    for (const s of strings) expect(s).not.toMatch(/[23]/);
  });
});
