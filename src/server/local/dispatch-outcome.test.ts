import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseSignature } from "./dispatch-state.ts";
import { composeSignature, dispatchOutcomePath, readDispatchOutcome } from "./dispatch-outcome.ts";

describe("composeSignature", () => {
  // 同一組資料，組出來再拆回去要一樣。
  const cases: { label: string; spec?: { phase?: string; approvals?: Record<string, { generated?: boolean; approved?: boolean }> } }[] = [
    { label: "fac-ready" },
    { label: "fac-needs-spec", spec: { phase: "requirements-generated", approvals: { requirements: { generated: true, approved: false } } } },
    {
      label: "fac-needs-spec",
      spec: {
        phase: "design-generated",
        approvals: { requirements: { generated: true, approved: true }, design: { generated: true, approved: false } },
      },
    },
    { label: "fac-needs-spec", spec: {} },
    {
      label: "fac-needs-spec",
      spec: {
        phase: "implementing",
        approvals: {
          requirements: { generated: true, approved: true },
          design: { generated: true, approved: true },
          tasks: { generated: true, approved: true },
        },
      },
    },
  ];

  it("丟進 parseSignature 拆回標籤、phase、三道記號", () => {
    const sigs = cases.map((c) => composeSignature(c.label, c.spec));
    expect(parseSignature(sigs[0] as string)).toEqual({ raw: "fac-ready", label: "fac-ready" });
    expect(parseSignature(sigs[1] as string)).toEqual({
      raw: "fac-needs-spec|requirements-generated|g-----",
      label: "fac-needs-spec",
      phase: "requirements-generated",
      marks: "g-----",
    });
    expect(parseSignature(sigs[2] as string)).toMatchObject({ phase: "design-generated", marks: "gag---" });
    expect(parseSignature(sigs[3] as string)).toMatchObject({ phase: "", marks: "------" });
    expect(parseSignature(sigs[4] as string)).toMatchObject({ phase: "implementing", marks: "gagaga" });
  });

  it("沒有 spec 就是標籤本身", () => {
    expect(composeSignature("fac-ready", undefined)).toBe("fac-ready");
  });
});

describe("readDispatchOutcome", () => {
  const dir = mkdtempSync(join(tmpdir(), "do-"));

  it("檔案不在回空物件", () => {
    expect(readDispatchOutcome(join(dir, "nope.json"))).toEqual({});
  });

  it("檔案壞掉回空物件，不丟錯", () => {
    const p = join(dir, "bad.json");
    writeFileSync(p, "{not json");
    expect(readDispatchOutcome(p)).toEqual({});
  });

  it("以任務編號為鍵，只留簽名與結果都是字串的", () => {
    const p = join(dir, "ok.json");
    writeFileSync(
      p,
      JSON.stringify({
        "7": { signature: "fac-ready", skill: "fac-implement", result: "advanced", at: "2026-12-04T00:00:00Z" },
        "8": { signature: 5 },
        abc: { signature: "x", result: "failed" },
      }),
    );
    expect(readDispatchOutcome(p)).toEqual({ 7: { signature: "fac-ready", result: "advanced" } });
  });

  it("seed 模式讀 seed/ 底下，其他讀 local_path/.factory", () => {
    expect(dispatchOutcomePath({ source: "seed", local_path: "/x", seedDir: "/s" })).toBe("/s/dispatch-outcome.json");
    expect(dispatchOutcomePath({ source: "github", local_path: "/x", seedDir: "/s" })).toBe(
      "/x/.factory/dispatch-outcome.json",
    );
  });
});
