import { describe, expect, it } from "vitest";
import {
  CHANGE_PCT,
  COVER_MIN_DAYS,
  CPU_WAIT_SHARE_PCT,
  DONE_MIN_TASKS,
  REASON_TEXT,
  REDO_STATIONS,
  ROUNDS_MIN,
  ROW_GAP_MAX_MS,
  SEGMENT_GAP_MAX_MS,
  STOP_SHARE_PCT,
  WINDOW_BUCKET_MS,
  WINDOW_DAYS,
} from "./weekly-rules.ts";

describe("weekly-rules", () => {
  it("每個門檻的值", () => {
    expect(WINDOW_DAYS).toBe(7);
    expect(COVER_MIN_DAYS).toBe(3);
    expect(DONE_MIN_TASKS).toBe(5);
    expect(ROUNDS_MIN).toBe(20);
    expect(STOP_SHARE_PCT).toBe(5);
    expect(CPU_WAIT_SHARE_PCT).toBe(20);
    expect(CHANGE_PCT).toBe(10);
    expect(ROW_GAP_MAX_MS).toBe(600_000);
    expect(SEGMENT_GAP_MAX_MS).toBe(ROW_GAP_MAX_MS);
    expect(WINDOW_BUCKET_MS).toBe(600_000);
    expect([...REDO_STATIONS]).toEqual(["實作", "審查", "驗證"]);
  });

  it("REASON_TEXT 有三個鍵，各是白話", () => {
    expect(Object.keys(REASON_TEXT).sort()).toEqual(["cpu", "github-quota", "usage-limit"]);
    expect(REASON_TEXT["usage-limit"]).toBe("撞到用量上限");
    expect(REASON_TEXT["github-quota"]).toBe("GitHub 額度低而停派");
    expect(REASON_TEXT.cpu).toBe("有工作在等 CPU");
  });
});
