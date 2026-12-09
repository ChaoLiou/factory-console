import { describe, expect, it } from "vitest";
import { HIGH_MIN_ROUNDS } from "../../shared/trace-rules.ts";
import { summarize, typicalOf } from "./trace-stats.ts";
import type { RoundRead } from "./traces.ts";

let n = 0;
function round(o: Partial<RoundRead> = {}): RoundRead {
  n += 1;
  return {
    id: `s${String(n).padStart(3, "0")}`,
    started_at: new Date(Date.UTC(2026, 0, 1, 0, n)).toISOString(),
    result: "success",
    turns: 1,
    model: "m",
    tokens: 100,
    cost: 1,
    blocked: 0,
    duration_ms: 1000,
    tools: [],
    ...o,
  };
}

const tokensHigh = (rs: RoundRead[]) => summarize(rs).rounds.map((r) => r.tokens_high);
const durationHigh = (rs: RoundRead[]) => summarize(rs).rounds.map((r) => r.duration_high);

describe("summarize 總計", () => {
  it("輪數、失敗輪數、總和", () => {
    const s = summarize([
      round({ tokens: 10, cost: 0.5, blocked: 1 }),
      round({ result: "failure", tokens: 20, cost: 0.25, blocked: 2 }),
    ]).summary;
    expect(s.rounds).toBe(2);
    expect(s.failed_rounds).toBe(1);
    expect(s.tokens).toBe(30);
    expect(s.cost).toBe(0.75);
    expect(s.blocked).toBe(3);
  });

  it("缺的輪略過並計入 missing", () => {
    const s = summarize([
      round({ tokens: 10, cost: null, blocked: null }),
      round({ tokens: null, cost: 2, blocked: 1 }),
    ]).summary;
    expect(s.tokens).toBe(10);
    expect(s.tokens_missing).toBe(1);
    expect(s.cost).toBe(2);
    expect(s.cost_missing).toBe(1);
    expect(s.blocked).toBe(1);
    expect(s.blocked_missing).toBe(1);
  });

  it("全部缺 token 時總計是 null，tokens_missing 等於輪數", () => {
    const s = summarize([round({ tokens: null }), round({ tokens: null }), round({ tokens: null })]).summary;
    expect(s.tokens).toBeNull();
    expect(s.tokens_missing).toBe(3);
  });

  it("模型去重，依第一次出現順序；全缺是空陣列", () => {
    expect(summarize([round({ model: "b" }), round({ model: "a" }), round({ model: "b" }), round({ model: null })]).summary.models).toEqual(["b", "a"]);
    expect(summarize([round({ model: null })]).summary.models).toEqual([]);
  });

  it("依開始時間由舊到新；相同的依 spanId", () => {
    const t = "2026-02-01T00:00:00.000Z";
    const a = round({ id: "a", started_at: t });
    const b = round({ id: "b", started_at: t });
    const old = round({ id: "z", started_at: "2026-01-01T00:00:00.000Z" });
    expect(summarize([b, a, old]).rounds.map((r) => r.id)).toEqual(["z", "a", "b"]);
    expect(summarize([a, old, b]).rounds.map((r) => r.id)).toEqual(["z", "a", "b"]);
  });

  it("不改輸入", () => {
    const rs = [round({ tokens: 5, tools: [{ name: "x", input: "i", input_truncated: false, started_at: null, denied: false, failed: false }] }), round(), round({ id: "0" })];
    const before = structuredClone(rs);
    summarize(rs);
    expect(rs).toEqual(before);
  });
});

describe("summarize 失敗多次", () => {
  it("1 輪失敗沒標，2 輪有標", () => {
    expect(summarize([round({ result: "failure" }), round()]).repeated_failure).toBe(false);
    expect(summarize([round({ result: "failure" }), round({ result: "failure" })]).repeated_failure).toBe(true);
  });
  it("no-result（其他）不算失敗", () => {
    const s = summarize([round({ result: "other" }), round({ result: "other" }), round({ result: "failure" })]);
    expect(s.summary.failed_rounds).toBe(1);
    expect(s.repeated_failure).toBe(false);
  });
});

describe("summarize 偏高", () => {
  it("2 輪不判斷", () => {
    expect(tokensHigh([round({ tokens: 1 }), round({ tokens: 1000 })])).toEqual([false, false]);
  });
  it("3 輪剛好兩倍有標（中位數含自己）", () => {
    expect(tokensHigh([round({ tokens: 100 }), round({ tokens: 100 }), round({ tokens: 200 })])).toEqual([false, false, true]);
  });
  it("兩倍少一點沒標", () => {
    expect(tokensHigh([round({ tokens: 100 }), round({ tokens: 100 }), round({ tokens: 199 })])).toEqual([false, false, false]);
  });
  it("缺值不進中位數也不標", () => {
    // 有值 100、100、200 → 中位數 100，200 有標；缺的不標。若缺值當 0，中位數會是 100 以下而全標。
    expect(tokensHigh([round({ tokens: 100 }), round({ tokens: null }), round({ tokens: 100 }), round({ tokens: 200 })])).toEqual([false, false, false, true]);
  });
  it("總輪數夠但有值的只有 2 輪：中位數是兩者平均，最大值不可能達兩倍，所以都不標", () => {
    expect(tokensHigh([round({ tokens: 10 }), round({ tokens: null }), round({ tokens: 100000 })])).toEqual([false, false, false]);
  });
  it("中位數 0 時只標值大於 0 的輪", () => {
    expect(durationHigh([round({ duration_ms: 0 }), round({ duration_ms: 0 }), round({ duration_ms: 1 })])).toEqual([false, false, true]);
  });
  it("時間全是 0 時沒有任何一輪偏高", () => {
    expect(durationHigh([round({ duration_ms: 0 }), round({ duration_ms: 0 }), round({ duration_ms: 0 })])).toEqual([false, false, false]);
  });
  it("偶數個值取中間兩個平均", () => {
    // 1, 1, 3, 4 → 中位數 (1+3)/2 = 2，門檻 4。取下中位數會標 3，取上中位數 4 也不會標。
    expect(tokensHigh([round({ tokens: 1 }), round({ tokens: 1 }), round({ tokens: 3 }), round({ tokens: 4 })])).toEqual([false, false, false, true]);
  });
  it("時間偏高、token 不高：只有 duration_high", () => {
    const out = summarize([
      round({ tokens: 100, duration_ms: 1000 }),
      round({ tokens: 100, duration_ms: 1000 }),
      round({ tokens: 100, duration_ms: 5000 }),
    ]).rounds;
    expect(out.map((r) => r.tokens_high)).toEqual([false, false, false]);
    expect(out.map((r) => r.duration_high)).toEqual([false, false, true]);
  });
  it("token 與時間都偏高：同一輪兩個都標", () => {
    const out = summarize([
      round({ tokens: 100, duration_ms: 1000 }),
      round({ tokens: 100, duration_ms: 1000 }),
      round({ tokens: 500, duration_ms: 5000 }),
    ]).rounds;
    expect(out.map((r) => r.tokens_high)).toEqual([false, false, true]);
    expect(out.map((r) => r.duration_high)).toEqual([false, false, true]);
  });
  it("兩輪時間相差數倍也不判斷", () => {
    expect(durationHigh([round({ duration_ms: 1000 }), round({ duration_ms: 9000 })])).toEqual([false, false]);
  });
  it("時間缺值不進中位數也不標", () => {
    expect(
      durationHigh([round({ duration_ms: 1000 }), round({ duration_ms: null }), round({ duration_ms: 1000 }), round({ duration_ms: 2000 })]),
    ).toEqual([false, false, false, true]);
  });
  it("費用是中位數的數倍也沒有任何偏高標示", () => {
    const out = summarize([round({ cost: 1 }), round({ cost: 1 }), round({ cost: 10 })]).rounds;
    for (const r of out) {
      expect(r.tokens_high).toBe(false);
      expect(r.duration_high).toBe(false);
      expect(Object.keys(r).filter((k) => k.endsWith("_high")).sort()).toEqual(["duration_high", "tokens_high"]);
    }
  });
  it("只拿同一站同一任務的輪比，別的任務的輪不影響結果", () => {
    // summarize 只吃呼叫端給的輪。別的任務的慢輪沒有被交給它，所以結果與沒有那些輪時一樣。
    const mine = [round({ duration_ms: 1000 }), round({ duration_ms: 1000 }), round({ duration_ms: 2000 })];
    const index = new Map<number, RoundRead[]>([
      [1, mine],
      [2, [round({ duration_ms: 900000 }), round({ duration_ms: 900000 }), round({ duration_ms: 900000 })]],
    ]);
    expect(summarize(index.get(1)!).rounds.map((r) => r.duration_high)).toEqual([false, false, true]);
  });
});

describe("typicalOf", () => {
  it("輪數不足 HIGH_MIN_ROUNDS 回 null", () => {
    expect(typicalOf([1000, 2000])).toBeNull();
    expect(typicalOf(Array.from({ length: HIGH_MIN_ROUNDS - 1 }, () => 1000))).toBeNull();
  });
  it("剛好 HIGH_MIN_ROUNDS 輪就算", () => {
    expect(typicalOf(Array.from({ length: HIGH_MIN_ROUNDS }, () => 1000))).toBe(1000);
  });
  it("沒有任何一輪有時間回 null", () => {
    expect(typicalOf([null, null, null, null])).toBeNull();
  });
  it("缺值算在輪數裡，但不進中位數", () => {
    expect(typicalOf([1000, null, 3000])).toBe(2000);
  });
  it("奇數個取中間", () => {
    expect(typicalOf([5000, 1000, 3000])).toBe(3000);
  });
  it("偶數個取中間兩個平均", () => {
    expect(typicalOf([1000, 4000, 2000, 3000])).toBe(2500);
  });
  it("不改輸入", () => {
    const xs = [3, 1, 2];
    typicalOf(xs);
    expect(xs).toEqual([3, 1, 2]);
  });
});

describe("summarize 時間總計", () => {
  it("加總", () => {
    const s = summarize([round({ duration_ms: 1500 }), round({ duration_ms: 2500 })]).summary;
    expect(s.duration_ms).toBe(4000);
    expect(s.duration_missing).toBe(0);
  });
  it("缺的略過並計入 duration_missing", () => {
    const s = summarize([round({ duration_ms: 1500 }), round({ duration_ms: null })]).summary;
    expect(s.duration_ms).toBe(1500);
    expect(s.duration_missing).toBe(1);
  });
  it("一站全缺時間：總計是 null，duration_missing 等於輪數", () => {
    const s = summarize([round({ duration_ms: null }), round({ duration_ms: null }), round({ duration_ms: null })]).summary;
    expect(s.duration_ms).toBeNull();
    expect(s.duration_missing).toBe(3);
  });
});
