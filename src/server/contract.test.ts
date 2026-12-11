import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "..", "..");
const contract = JSON.parse(readFileSync(join(ROOT, ".factory", "contract.json"), "utf8")) as {
  preview: { up_command: string };
  allowance: { kind: string; value: string; why: string }[];
  allowance_why: string;
  design?: { system?: string };
};

describe(".factory/contract.json：讀取畫面", () => {
  it("up_command 在 seed 模式帶 40 毫秒的延遲", () => {
    expect(contract.preview.up_command).toBe(
      "npm ci && npm run build && CONSOLE_SOURCE=seed CONSOLE_SEED_DELAY_MS=40 npm start",
    );
  });

  it("allowance 有 .loading-screen，而且每一項都有理由", () => {
    expect(contract.allowance).toContainEqual({
      kind: "selector",
      value: ".loading-screen",
      why: "讀取畫面的秒數與百分比每次都不同",
    });
    // 第四項 .age-badge 是 pipeline-standing 3.4 加的，第五項 .bell-time 是 bell-skipped 3.3 加的。
    // 第六項 .box-count 是 blocked-by-who 3.2 加的（產線圖框標題的筆數）。
    // 第七項 .of-parent 是 subtask-of-parent 2.2 加的（子任務編號旁的 of #N）。
    expect(contract.allowance).toHaveLength(7);
    expect(contract.allowance.map((a) => a.value)).toContain(".bell-time");
    expect(contract.allowance.map((a) => a.value)).toContain(".box-count");
    expect(contract.allowance.map((a) => a.value)).toContain(".of-parent");
    for (const a of contract.allowance) expect(a.why).not.toBe("");
    expect(contract.allowance_why).toContain("七項");
  });
});

describe(".factory/contract.json：設計規範路徑", () => {
  it("design.system 指向 docs/design-system.md，而且那個檔案存在", () => {
    expect(contract.design?.system).toBe("docs/design-system.md");
    expect(existsSync(join(ROOT, contract.design?.system ?? "__missing__"))).toBe(true);
  });
});
