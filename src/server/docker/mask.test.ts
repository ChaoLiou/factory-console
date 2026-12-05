import { describe, expect, it } from "vitest";
import { maskSecrets } from "./mask.ts";

const M = "[已遮]";
const body = "Ab1Cd2Ef3Gh4Ij5Kl6Mn7"; // 21 個英數字元

describe("maskSecrets 四種樣式", () => {
  it("GitHub 權杖：六種前綴", () => {
    for (const p of ["ghp_", "gho_", "ghu_", "ghs_", "ghr_", "github_pat_"]) {
      expect(maskSecrets(`x ${p}${body} y`)).toBe(`x ${M} y`);
    }
  });

  it("Claude 權杖", () => {
    expect(maskSecrets(`key sk-ant-api03-${body}-_ end`)).toBe(`key ${M} end`);
  });

  it("環境變數寫法：變數名留著，值換掉", () => {
    for (const n of ["GH_TOKEN", "GITHUB_TOKEN", "CLAUDE_CODE_OAUTH_TOKEN"]) {
      expect(maskSecrets(`${n}=short-value next`)).toBe(`${n}=${M} next`);
    }
  });

  it("Authorization 標頭：前綴留著，值換掉", () => {
    expect(maskSecrets("Authorization: Bearer abc")).toBe(`Authorization: Bearer ${M}`);
    expect(maskSecrets("Authorization: token abc")).toBe(`Authorization: token ${M}`);
    expect(maskSecrets(`curl -H 'x' Bearer ${body}`)).toBe(`curl -H 'x' Bearer ${M}`);
  });
});

describe("maskSecrets 邊界", () => {
  it("前綴後面不到 20 個英數字元不遮", () => {
    expect(maskSecrets("ghp_")).toBe("ghp_");
    expect(maskSecrets("ghp_abc123")).toBe("ghp_abc123");
    expect(maskSecrets("ghp_" + "a".repeat(19))).toBe("ghp_" + "a".repeat(19));
    expect(maskSecrets("ghp_" + "a".repeat(20))).toBe(M);
  });

  it("一個權杖被換行切開仍遮掉", () => {
    expect(maskSecrets(`ghp_${body.slice(0, 10)}\n${body.slice(10)} done`)).toBe(`${M} done`);
    expect(maskSecrets(`ghp_${body.slice(0, 10)}\r\n${body.slice(10)} done`)).toBe(`${M} done`);
  });

  it("同一行兩個都遮", () => {
    expect(maskSecrets(`ghp_${body} and sk-ant-${body}`)).toBe(`${M} and ${M}`);
  });

  it("沒有東西可遮時原樣", () => {
    const s = "build ok\nghp_ 只是文字\n  indent  \n";
    expect(maskSecrets(s)).toBe(s);
    expect(maskSecrets("")).toBe("");
  });

  it("遮兩次與遮一次相同", () => {
    const s = `GH_TOKEN=abc ghp_${body} Authorization: Bearer xyz sk-ant-${body}`;
    const once = maskSecrets(s);
    expect(maskSecrets(once)).toBe(once);
  });

  it("長度不洩漏", () => {
    expect(maskSecrets("ghp_" + "a".repeat(20))).toBe(maskSecrets("ghp_" + "a".repeat(80)));
  });
});
