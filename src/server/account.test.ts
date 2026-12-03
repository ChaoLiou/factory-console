import { describe, expect, it } from "vitest";
import { resolveAccount } from "./account.ts";

describe("resolveAccount：哪個帳號寫的證據才算數", () => {
  it("設定檔明寫就用它，不跑 gh", () => {
    let calls = 0;
    const a = resolveAccount({ source: "github", account: "factory-bot" }, () => {
      calls++;
      return "x";
    });
    expect(a).toBe("factory-bot");
    expect(calls).toBe(0);
  });

  it("沒寫就問 gh：gh api user，對應 gh auth token 的那個帳號", () => {
    const argv: string[][] = [];
    const a = resolveAccount({ source: "github" }, (args) => {
      argv.push(args);
      return "owner-login\n";
    });
    expect(a).toBe("owner-login");
    expect(argv).toEqual([["api", "user", "--jq", ".login"]]);
  });

  it("gh 失敗或回空：null，沒有人算數，不猜", () => {
    expect(resolveAccount({ source: "github" }, () => { throw new Error("no gh"); })).toBeNull();
    expect(resolveAccount({ source: "github" }, () => "  \n")).toBeNull();
  });

  it("seed 模式：不跑 gh，用 seed 資料裡的帳號", () => {
    let calls = 0;
    const a = resolveAccount({ source: "seed" }, () => {
      calls++;
      return "x";
    });
    expect(a).toBe("seed-owner");
    expect(calls).toBe(0);
  });
});
