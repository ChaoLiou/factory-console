import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseSignature, readDispatchState } from "./dispatch-state.ts";

describe("派工簽名", () => {
  it("只有標籤：拆出標籤，沒有 phase", () => {
    expect(parseSignature("fac-ready")).toEqual({ raw: "fac-ready", label: "fac-ready" });
  });

  it("三段：標籤、phase、三道記號", () => {
    expect(parseSignature("fac-needs-spec|design-generated|gaga--")).toEqual({
      raw: "fac-needs-spec|design-generated|gaga--",
      label: "fac-needs-spec",
      phase: "design-generated",
      marks: "gaga--",
    });
  });

  it("phase 可以是空字串", () => {
    expect(parseSignature("fac-needs-spec||------")).toMatchObject({
      label: "fac-needs-spec",
      phase: "",
      marks: "------",
    });
  });

  it("亂字串只有原始簽名", () => {
    for (const s of ["", "亂 字串", "a|b", "a|b|c|d", "a|b|zz----", "FAC-READY"]) {
      expect(parseSignature(s)).toEqual({ raw: s });
    }
  });
});

describe("readDispatchState", () => {
  const dir = mkdtempSync(join(tmpdir(), "ds-"));
  mkdirSync(join(dir, ".factory"));

  it("檔案不存在回空", () => {
    expect(readDispatchState(join(dir, "nope.json"))).toEqual({});
  });

  it("以任務編號為鍵，每一筆拆開", () => {
    const p = join(dir, ".factory", "dispatch-state.json");
    writeFileSync(
      p,
      JSON.stringify({ "7": "fac-ready", "8": "fac-needs-spec|requirements-generated|g-----", "9": "亂" }),
    );
    expect(readDispatchState(p)).toEqual({
      7: { raw: "fac-ready", label: "fac-ready" },
      8: {
        raw: "fac-needs-spec|requirements-generated|g-----",
        label: "fac-needs-spec",
        phase: "requirements-generated",
        marks: "g-----",
      },
      9: { raw: "亂" },
    });
  });

  it("檔案壞掉回空，不丟例外", () => {
    const p = join(dir, "bad.json");
    writeFileSync(p, "{not json");
    expect(readDispatchState(p)).toEqual({});
  });
});
