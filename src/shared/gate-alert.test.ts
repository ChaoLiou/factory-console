import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { ContainersState } from "../web/detail/useContainers.ts";
import { gateAlerts } from "./gate-alert.ts";
import type { ContainerView, StationView, Task, TraceRound } from "./model.ts";

const round = (result: TraceRound["result"]): TraceRound => ({
  id: `r-${result}`,
  started_at: "2026-01-01T00:00:00Z",
  result,
  turns: null,
  model: null,
  tokens: null,
  cost: null,
  blocked: null,
  duration_ms: null,
  tokens_high: false,
  duration_high: false,
  tools: [],
});

function station(opts: { current: boolean; skill?: string; rounds?: TraceRound["result"][] | null }): StationView {
  const rounds = opts.rounds;
  return {
    station: "實作",
    visited: true,
    current: opts.current,
    skill: opts.skill ?? "fac-implement",
    label_events: [],
    comments: [],
    dispatch: null,
    trace:
      rounds === null || rounds === undefined
        ? null
        : {
            rounds: rounds.map(round),
            summary: {} as never,
            repeated_failure: false,
          },
  } as StationView;
}

function task(stations: StationView[]): Task {
  return { number: 1, line: { stations } } as unknown as Task;
}

const okTask = task([station({ current: true, rounds: ["success"] })]);
const failTask = task([station({ current: true, rounds: ["success", "failure"], skill: "fac-verify" })]);

const container = (name: string, state: ContainerView["state"]): ContainerView => ({
  name,
  skill: null,
  station: null,
  state,
  started_at: null,
  elapsed_s: null,
  log: { status: "ok", lines: [], total: 0, total_exceeds: false },
});

const loaded = (containers: ContainerView[]): ContainersState => ({
  phase: "loaded",
  result: { status: "ok", containers },
  stale: null,
});
const unreadable: ContainersState = { phase: "loaded", result: { status: "unreadable", reason: "連不上" }, stale: null };
const loading: ContainersState = { phase: "loading" };

describe("gateAlerts", () => {
  it("容器失敗：列出失敗容器的名稱，跑中的不列", () => {
    const r = gateAlerts(okTask, loaded([container("a", "failed"), container("b", "running"), container("c", "failed")]));
    expect(r).toEqual([{ kind: "container-failed", names: ["a", "c"] }]);
  });

  it("讀不到：回原因", () => {
    expect(gateAlerts(okTask, unreadable)).toEqual([{ kind: "docker-unreadable", reason: "連不上" }]);
  });

  it("第 N 輪失敗：N 等於 rounds.length，帶 skill", () => {
    expect(gateAlerts(failTask, loaded([]))).toEqual([{ kind: "round-failed", round: 2, skill: "fac-verify" }]);
  });

  it("讀不到與第 N 輪失敗同時成立回兩筆，順序固定", () => {
    const t = task([station({ current: true, rounds: ["failure"] })]);
    expect(gateAlerts(t, unreadable)).toEqual([
      { kind: "docker-unreadable", reason: "連不上" },
      { kind: "round-failed", round: 1, skill: "fac-implement" },
    ]);
  });

  it("容器失敗與第 N 輪失敗同時成立回兩筆，順序固定", () => {
    const t = task([station({ current: true, rounds: ["failure"] })]);
    expect(gateAlerts(t, loaded([container("a", "failed")]))).toEqual([
      { kind: "container-failed", names: ["a"] },
      { kind: "round-failed", round: 1, skill: "fac-implement" },
    ]);
  });

  it("三種都不成立回空陣列", () => {
    expect(gateAlerts(okTask, loaded([container("a", "running")]))).toEqual([]);
    expect(gateAlerts(okTask, loaded([]))).toEqual([]);
  });

  it("loading 只判第三種", () => {
    expect(gateAlerts(okTask, loading)).toEqual([]);
    expect(gateAlerts(failTask, loading)).toEqual([{ kind: "round-failed", round: 2, skill: "fac-verify" }]);
  });

  it("stale 不是 null 時當成讀不到，原因是 stale 那段字", () => {
    const s: ContainersState = { phase: "loaded", result: { status: "ok", containers: [] }, stale: "逾時" };
    expect(gateAlerts(okTask, s)).toEqual([{ kind: "docker-unreadable", reason: "逾時" }]);
  });

  it("stale 時舊結果裡的失敗容器不列成容器失敗", () => {
    const s: ContainersState = {
      phase: "loaded",
      result: { status: "ok", containers: [container("a", "failed")] },
      stale: "逾時",
    };
    expect(gateAlerts(okTask, s)).toEqual([{ kind: "docker-unreadable", reason: "逾時" }]);
  });

  it("別站失敗不算", () => {
    const t = task([
      station({ current: false, skill: "fac-spec", rounds: ["failure"] }),
      station({ current: true, rounds: ["success"] }),
    ]);
    expect(gateAlerts(t, loaded([]))).toEqual([]);
  });

  it("沒有 current 站回空", () => {
    expect(gateAlerts(task([station({ current: false, rounds: ["failure"] })]), loaded([]))).toEqual([]);
    expect(gateAlerts(task([]), loaded([]))).toEqual([]);
  });

  it("trace 是 null 或 rounds 是空，不成立", () => {
    expect(gateAlerts(task([station({ current: true, rounds: null })]), loaded([]))).toEqual([]);
    expect(gateAlerts(task([station({ current: true, rounds: [] })]), loaded([]))).toEqual([]);
  });

  it("最後一輪是 success 或 other 回空", () => {
    expect(gateAlerts(task([station({ current: true, rounds: ["failure", "other"] })]), loaded([]))).toEqual([]);
    expect(gateAlerts(task([station({ current: true, rounds: ["other"] })]), loaded([]))).toEqual([]);
  });

  it("前一輪失敗而最後一輪成功回空", () => {
    expect(gateAlerts(task([station({ current: true, rounds: ["failure", "success"] })]), loaded([]))).toEqual([]);
  });

  it("round 等於 rounds.length", () => {
    const t = task([station({ current: true, rounds: ["success", "success", "failure"] })]);
    expect(gateAlerts(t, loaded([]))).toEqual([{ kind: "round-failed", round: 3, skill: "fac-implement" }]);
  });

  it("原始碼是純函式：沒有 fetch、Date", () => {
    const src = readFileSync(new URL("./gate-alert.ts", import.meta.url), "utf8");
    expect(src).not.toContain("fetch");
    expect(src).not.toContain("Date");
  });
});
