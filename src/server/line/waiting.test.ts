import { describe, expect, it } from "vitest";
import type { SpecFile } from "../source/types.ts";
import { computeWaiting } from "./waiting.ts";

function specJson(feature: string, issue: number | undefined, gates: Record<string, [boolean, boolean]>): SpecFile {
  const approvals = Object.fromEntries(
    Object.entries(gates).map(([k, [g, a]]) => [k, { generated: g, approved: a }]),
  );
  return {
    path: `specs/${feature}/spec.json`,
    sha: "s",
    content: JSON.stringify({ feature_name: feature, ...(issue === undefined ? {} : { issue }), approvals }),
  };
}

const open = (n: number) => ({ number: n, state: "open" as const });

describe("等廠主", () => {
  it("四個標籤各自等廠主做的事", () => {
    expect(computeWaiting(open(1), ["fac-needs-info"], [])).toEqual(["回答分辨站的提問"]);
    expect(computeWaiting(open(1), ["fac-needs-decision"], [])).toEqual(["決定送回分辨或判定不做"]);
    expect(computeWaiting(open(1), ["fac-evidence"], [])).toEqual(["看證據，然後合併或退回"]);
    expect(computeWaiting(open(1), ["fac-wont-do"], [])).toEqual(["關掉任務"]);
  });

  it("別的狀態標籤不在等廠主", () => {
    for (const l of ["fac-triage", "fac-ready", "fac-needs-spec", "fac-in-pr", "fac-review-clean", "fac-review-flagged"]) {
      expect(computeWaiting(open(1), [l], []), l).toEqual([]);
    }
  });

  it("規格一道 generated true、approved false：用 spec.json 的 issue 列進等廠主", () => {
    const specs = [specJson("console", 2, { requirements: [true, true], design: [true, false], tasks: [false, false] })];
    expect(computeWaiting(open(2), ["fac-needs-spec"], specs)).toEqual(["核准或退回 design"]);
    expect(computeWaiting(open(3), ["fac-needs-spec"], specs)).toEqual([]);
  });

  it("generated false 或已核准的道不算", () => {
    const specs = [specJson("a", 2, { requirements: [true, true], design: [false, false], tasks: [false, false] })];
    expect(computeWaiting(open(2), [], specs)).toEqual([]);
  });

  it("spec.json 沒有 issue、壞掉的，不列進任何任務", () => {
    const specs = [
      specJson("a", undefined, { requirements: [true, false] }),
      { path: "specs/b/spec.json", sha: "s", content: "{壞掉" },
      { path: "specs/c/design.md", sha: "s", content: "x" },
    ];
    expect(computeWaiting(open(2), [], specs)).toEqual([]);
  });

  it("兩個條件同時成立就兩條", () => {
    const specs = [specJson("a", 2, { requirements: [true, false] })];
    expect(computeWaiting(open(2), ["fac-wont-do"], specs)).toEqual(["關掉任務", "核准或退回 requirements"]);
  });

  it("關掉的任務不在等廠主", () => {
    const specs = [specJson("a", 2, { requirements: [true, false] })];
    expect(computeWaiting({ number: 2, state: "closed" }, ["fac-wont-do"], specs)).toEqual([]);
  });
});
