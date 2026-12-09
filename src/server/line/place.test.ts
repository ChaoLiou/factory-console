import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { Box, DispatchRecord, Place } from "../../shared/model.ts";
import { composeSignature, type DispatchOutcome } from "../local/dispatch-outcome.ts";
import { parseSignature } from "../local/dispatch-state.ts";
import type { IssueRef, SpecFile, TimelineEvent } from "../source/types.ts";
import { deriveLine } from "./derive.ts";
import { derivePlace } from "./place.ts";
import { loadDispatchTable } from "./table.ts";
import { computeWaiting, computeWaitingItems } from "./waiting.ts";

const table = loadDispatchTable(resolve(import.meta.dirname, "..", "..", ".."));

const T1 = "2026-12-01T08:00:00Z";
const T2 = "2026-12-02T08:00:00Z";
const T3 = "2026-12-03T08:00:00Z";

interface Case {
  labels?: string[];
  state?: "open" | "closed";
  timeline?: TimelineEvent[];
  specs?: SpecFile[];
  dispatchSig?: string;
  outcome?: DispatchOutcome;
}

function specFile(issue: number, approvals: Record<string, { generated: boolean; approved: boolean }>, extra: object = {}): SpecFile {
  return {
    path: `specs/f${issue}/spec.json`,
    content: JSON.stringify({ issue, phase: "p", approvals, ...extra }),
    sha: "x",
  };
}

function place(c: Case, number = 7): Place | null {
  const labels = c.labels ?? [];
  const issue: IssueRef = {
    number,
    title: "t",
    body: "",
    state: c.state ?? "open",
    labels,
    created_at: T1,
  };
  const timeline = c.timeline ?? [];
  const statusLabels = labels.filter((l) => table.statusLabels.has(l));
  const specs = c.specs ?? [];
  const dispatch: DispatchRecord | undefined = c.dispatchSig ? parseSignature(c.dispatchSig) : undefined;
  const waiting = computeWaiting(issue, statusLabels, specs);
  const line = deriveLine({
    task: issue,
    timeline,
    pulls: [],
    table,
    dispatch,
    waiting,
    waiting_items: computeWaitingItems(issue, statusLabels, specs),
    account: null,
    traces: { get: () => [] },
  });
  return derivePlace({ task: issue, statusLabels, line, timeline, specs, table, dispatch, outcome: c.outcome });
}

const labeled = (label: string, at: string): TimelineEvent => ({ type: "labeled", label, at, actor: "a" });

describe("框決定表：每一列一筆", () => {
  const gate = [specFile(7, { requirements: { generated: true, approved: false } })];
  const rows: [string, Case, Box][] = [
    ["2 異常（兩個狀態標籤）", { labels: ["fac-ready", "fac-in-pr"] }, "異常"],
    ["3 ui-branch", { labels: ["ui-branch", "fac-ready"] }, "畫面稿"],
    ["4 沒有狀態標籤", { labels: [] }, "入口"],
    ["5 規格關卡", { labels: ["fac-needs-spec"], specs: gate }, "規格關卡"],
    ["6 審查關卡", { labels: ["fac-review-flagged"] }, "審查關卡"],
    ["7 驗證關卡", { labels: ["fac-evidence"] }, "驗證關卡"],
    ["8 待補充", { labels: ["fac-needs-info"] }, "待補充"],
    ["9 待裁決", { labels: ["fac-needs-decision"] }, "待裁決"],
    ["10 不處理", { labels: ["fac-wont-do"] }, "不處理"],
    ["11 fac-triage → 分辨", { labels: ["fac-triage"] }, "分辨"],
    ["11 fac-needs-spec 沒有關卡 → 規格", { labels: ["fac-needs-spec"] }, "規格"],
    ["11 fac-ready → 實作", { labels: ["fac-ready"] }, "實作"],
    ["11 fac-in-pr → 審查", { labels: ["fac-in-pr"] }, "審查"],
    ["11 fac-review-clean → 驗證", { labels: ["fac-review-clean"] }, "驗證"],
  ];
  for (const [name, c, box] of rows) {
    it(name, () => expect(place(c)?.box).toBe(box));
  }

  it("1 任務關了：place 是 null", () => {
    expect(place({ labels: ["fac-ready"], state: "closed" })).toBeNull();
  });
});

describe("框的邊界條件", () => {
  it("兩個狀態標籤：異常，不猜放哪一框，since 是 null", () => {
    const p = place({
      labels: ["fac-ready", "fac-needs-info"],
      timeline: [labeled("fac-ready", T1), labeled("fac-needs-info", T2)],
    });
    expect(p).toMatchObject({ box: "異常", since: null });
  });

  it("ui-branch 加 fac-needs-spec：畫面分支先", () => {
    const gate = [specFile(7, { requirements: { generated: true, approved: false } })];
    expect(place({ labels: ["ui-branch", "fac-needs-spec"], specs: gate })?.box).toBe("畫面稿");
  });

  it("派工檔讀不到：不跑中，照等或排隊", () => {
    expect(place({ labels: ["fac-ready"] })).toMatchObject({ box: "實作", state: "queued" });
    expect(place({ labels: ["fac-needs-info"] })).toMatchObject({ box: "待補充", state: "waiting" });
  });

  it("spec.json 壞掉：當成沒有 spec，落到規格站", () => {
    const bad: SpecFile = { path: "specs/x/spec.json", content: "{oops", sha: "x" };
    expect(place({ labels: ["fac-needs-spec"], specs: [bad] })).toMatchObject({ box: "規格", state: "queued" });
  });
});

describe("狀態", () => {
  it("三個關卡與畫面分支是 waiting", () => {
    expect(place({ labels: ["fac-review-flagged"] })?.state).toBe("waiting");
    expect(place({ labels: ["fac-evidence"] })?.state).toBe("waiting");
    expect(place({ labels: ["ui-branch"] })?.state).toBe("waiting");
    const gate = [specFile(7, { requirements: { generated: true, approved: false } })];
    expect(place({ labels: ["fac-needs-spec"], specs: gate })?.state).toBe("waiting");
  });

  it("其他是 queued", () => {
    expect(place({ labels: ["fac-triage"] })?.state).toBe("queued");
    expect(place({ labels: [] })?.state).toBe("queued");
  });
});

describe("跑中規則", () => {
  const sig = "fac-ready";

  it("簽名相同、沒有結果：running", () => {
    expect(place({ labels: ["fac-ready"], dispatchSig: sig })?.state).toBe("running");
  });

  it("簽名相同、有同一個簽名的結果：不跑中", () => {
    const p = place({
      labels: ["fac-ready"],
      dispatchSig: sig,
      outcome: { signature: sig, result: "stopped" },
    });
    expect(p?.state).toBe("queued");
  });

  it("簽名不同（派過的是別的標籤）：不跑中", () => {
    expect(place({ labels: ["fac-ready"], dispatchSig: "fac-triage" })?.state).toBe("queued");
  });

  it("結果的簽名是上一輪的，這一輪簽名相同而還沒結果：running", () => {
    const p = place({
      labels: ["fac-ready"],
      dispatchSig: sig,
      outcome: { signature: "fac-triage", result: "advanced" },
    });
    expect(p?.state).toBe("running");
  });

  it("fac-needs-spec 的簽名要帶 spec 的 phase 與三道記號", () => {
    const spec = specFile(7, { requirements: { generated: true, approved: true } });
    const s = composeSignature("fac-needs-spec", JSON.parse(spec.content));
    expect(place({ labels: ["fac-needs-spec"], specs: [spec], dispatchSig: s })?.state).toBe("running");
    // 只有標籤的舊簽名不等於現在的簽名
    expect(place({ labels: ["fac-needs-spec"], specs: [spec], dispatchSig: "fac-needs-spec" })?.state).toBe("queued");
  });

  it("跑中的框不變：fac-review-flagged 仍在審查關卡", () => {
    expect(place({ labels: ["fac-review-flagged"], dispatchSig: "fac-review-flagged" })).toMatchObject({
      box: "審查關卡",
      state: "running",
    });
  });
});

describe("blocker_station：派工會不會因擋住者而不派這一站", () => {
  const spec = (phase: string, extra: object = {}) => [specFile(7, {}, { phase, ...extra })];

  it("實作站為真", () => {
    expect(place({ labels: ["fac-ready"] })?.blocker_station).toBe(true);
  });

  it("規格站：design 那一道起為真（phase 不在 spec_reads_code 的例外裡）", () => {
    expect(place({ labels: ["fac-needs-spec"], specs: spec("design-generated") })).toMatchObject({ box: "規格", blocker_station: true });
    expect(place({ labels: ["fac-needs-spec"], specs: spec("requirements-generated") })?.blocker_station).toBe(true);
  });

  it("規格站：requirements 還在寫（initialized 或空）為假，預先核准為真", () => {
    expect(place({ labels: ["fac-needs-spec"], specs: spec("initialized") })?.blocker_station).toBe(false);
    expect(place({ labels: ["fac-needs-spec"], specs: spec("") })?.blocker_station).toBe(false);
    expect(place({ labels: ["fac-needs-spec"], specs: spec("initialized", { preapproved: { quote: "q" } }) })?.blocker_station).toBe(true);
  });

  it("規格站：implementing 與 done 為假", () => {
    expect(place({ labels: ["fac-needs-spec"], specs: spec("implementing") })?.blocker_station).toBe(false);
    expect(place({ labels: ["fac-needs-spec"], specs: spec("done") })?.blocker_station).toBe(false);
  });

  it("規格站：沒有 spec.json 為假", () => {
    expect(place({ labels: ["fac-needs-spec"] })).toMatchObject({ box: "規格", blocker_station: false });
  });

  it("非實作、非規格的站為假", () => {
    for (const labels of [["fac-triage"], ["fac-in-pr"], ["fac-review-clean"], ["fac-needs-decision"], []]) {
      expect(place({ labels })?.blocker_station).toBe(false);
    }
  });
});

describe("stopped_from 先放預設值", () => {
  it("第 2 塊才算值，這一塊一律 null", () => {
    expect(place({ labels: ["fac-needs-decision"] })?.stopped_from).toBeNull();
    expect(place({ labels: ["fac-ready"] })?.stopped_from).toBeNull();
  });
});

describe("since", () => {
  it("取現在這個狀態標籤最後一次貼上的時間", () => {
    const p = place({
      labels: ["fac-evidence"],
      timeline: [labeled("fac-evidence", T1), labeled("fac-review-clean", T2), labeled("fac-evidence", T3)],
    });
    expect(p?.since).toBe(T3);
  });

  it("規格關卡：spec.json 的 updated_at 與標籤時間取晚的", () => {
    const late = specFile(7, { requirements: { generated: true, approved: false } }, { updated_at: T3 });
    expect(place({ labels: ["fac-needs-spec"], specs: [late], timeline: [labeled("fac-needs-spec", T1)] })?.since).toBe(T3);
    const early = specFile(7, { requirements: { generated: true, approved: false } }, { updated_at: T1 });
    expect(place({ labels: ["fac-needs-spec"], specs: [early], timeline: [labeled("fac-needs-spec", T2)] })?.since).toBe(T2);
  });

  it("沒有狀態標籤的畫面分支：取 ui-branch 貼上的時間", () => {
    expect(place({ labels: ["ui-branch"], timeline: [labeled("ui-branch", T2)] })?.since).toBe(T2);
  });

  it("找不到標籤事件：null", () => {
    expect(place({ labels: ["fac-evidence"] })?.since).toBeNull();
  });
});
