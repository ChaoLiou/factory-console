import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { checkNode, parseMinimum } from "./check-node.mjs";

describe("check-node", () => {
  it("從 engines 讀出最低版本", () => {
    expect(parseMinimum(">=26.13.1 <27")).toEqual([26, 13, 1]);
  });

  it("26.13.0 低於最低修補版本，失敗", () => {
    expect(checkNode("v26.13.0", ">=26.13.1 <27").ok).toBe(false);
  });

  it("26.13.1 剛好，通過", () => {
    expect(checkNode("v26.13.1", ">=26.13.1 <27").ok).toBe(true);
  });

  it("27.0.0 跑出版本線，失敗", () => {
    expect(checkNode("v27.0.0", ">=26.13.1 <27").ok).toBe(false);
  });

  it("命令列給 26.13.0 時 npm run check:node 的程序以非零結束", () => {
    let code = 0;
    try {
      execFileSync("node", ["scripts/check-node.mjs", "v26.13.0"], { stdio: "pipe" });
    } catch (e) {
      code = e.status;
    }
    expect(code).not.toBe(0);
  });
});
