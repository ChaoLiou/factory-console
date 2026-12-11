import { describe, expect, it } from "vitest";
import type { Station } from "../../shared/model.ts";
import { computeWhere } from "./where-stats.ts";
import type { WhereRound } from "./where-rounds.ts";

const NOW = Date.parse("2026-12-04T12:00:00Z");
const H = 3_600_000;
let seq = 0;

function r(o: Partial<WhereRound> = {}): WhereRound {
  seq += 1;
  return {
    id: `r${seq}`,
    at: NOW - H,
    ms: null,
    task: 1,
    station: "實作",
    skill: "fac-implement",
    tokens: 100,
    cost: 1,
    turns: null,
    prompt: null,
    cache_read: null,
    result: "success",
    duration_ms: null,
    ...o,
  };
}

const run = (rounds: WhereRound[], range: "24h" | "7d" | "all" = "all", ratio = 2) =>
  computeWhere(rounds, { range, nowMs: NOW, ratio });

describe("範圍", () => {
  const edge = (ms: number) => [r({ at: NOW - ms, tokens: 1 })];
  it("24h：剛好 24 小時前算，前一毫秒不算", () => {
    expect(run(edge(24 * H), "24h").total.rounds).toBe(1);
    expect(run(edge(24 * H + 1), "24h").total.rounds).toBe(0);
  });
  it("7d：剛好 7 天前算，前一毫秒不算", () => {
    expect(run(edge(7 * 24 * H), "7d").total.rounds).toBe(1);
    expect(run(edge(7 * 24 * H + 1), "7d").total.rounds).toBe(0);
  });
  it("all 不限，未來的輪也算", () => {
    expect(run([...edge(1000 * 24 * H), ...edge(-5 * H)], "all").total.rounds).toBe(2);
    expect(run(edge(-5 * H), "24h").total.rounds).toBe(1);
  });
  it("回應帶 range 與 ratio", () => {
    expect(run([], "7d", 3)).toMatchObject({ range: "7d", ratio: 3 });
  });
});

describe("總量", () => {
  it("含沒有任務編號、沒有站別的輪", () => {
    const t = run([r({ tokens: 10, cost: 1 }), r({ task: null, station: null, tokens: 5, cost: 2 })]).total;
    expect(t).toEqual({ rounds: 2, tokens: 15, cost: 3, tokens_missing: 0, cost_missing: 0 });
  });
  it("缺值只計缺了幾輪，不當 0 加", () => {
    const t = run([r({ tokens: 10, cost: null }), r({ tokens: null, cost: 2 }), r({ tokens: 5, cost: 4 })]).total;
    expect(t).toEqual({ rounds: 3, tokens: 15, cost: 6, tokens_missing: 1, cost_missing: 1 });
  });
  it("全缺是 null 不是 0", () => {
    const t = run([r({ tokens: null, cost: null })]).total;
    expect(t).toMatchObject({ tokens: null, cost: null, tokens_missing: 1, cost_missing: 1 });
  });
  it("沒有輪時各欄是空而不是 0", () => {
    const x = run([]);
    expect(x.total).toEqual({ rounds: 0, tokens: null, cost: null, tokens_missing: 0, cost_missing: 0 });
    expect(x.stations).toEqual([]);
    expect(x.tasks).toEqual([]);
    expect(x.heavy).toEqual([]);
    expect(x.unknown_rounds).toBe(0);
    expect(x.monitor).toEqual({ state: "none" });
  });
});

describe("各站占比", () => {
  it("分母是總量，四捨五入，不屬於八站的輪進總量與 unknown_rounds", () => {
    const x = run([
      r({ station: "實作", tokens: 100 }),
      r({ station: "規格", tokens: 100 }),
      r({ station: null, tokens: 100, task: null }),
    ]);
    expect(x.stations.map((s) => [s.station, s.share_pct]).sort()).toEqual([
      ["實作", 33],
      ["規格", 33],
    ]);
    expect(x.unknown_rounds).toBe(1);
    expect(x.total.rounds).toBe(3);
  });
  it("四捨五入：2/3 是 67", () => {
    const x = run([r({ station: "實作", tokens: 200 }), r({ station: "規格", tokens: 100 })]);
    expect(x.stations.map((s) => s.share_pct)).toEqual([67, 33]);
  });
  it("由多到少排序；沒有輪的站不列；站的輪數含缺 token 的輪", () => {
    const x = run([
      r({ station: "規格", tokens: 10 }),
      r({ station: "實作", tokens: 90 }),
      r({ station: "實作", tokens: null }),
    ]);
    expect(x.stations.map((s) => s.station)).toEqual<Station[]>(["實作", "規格"]);
    expect(x.stations[0]).toMatchObject({ rounds: 2, tokens: 90 });
  });
  it("總量 token 是 null 或 0 時百分比是 null", () => {
    expect(run([r({ tokens: null })]).stations[0]).toMatchObject({ tokens: null, share_pct: null });
    expect(run([r({ tokens: 0 })]).stations[0]).toMatchObject({ tokens: 0, share_pct: null });
  });
  it("各站中位數含沒有任務編號的輪；偶數輪取平均；缺 token 不算", () => {
    const x = run([
      r({ tokens: 10 }),
      r({ tokens: 30, task: null }),
      r({ tokens: null }),
      r({ station: "規格", tokens: 7 }),
    ]);
    const by = Object.fromEntries(x.stations.map((s) => [s.station, s.median_tokens]));
    expect(by["實作"]).toBe(20);
    expect(by["規格"]).toBe(7);
  });
  it("奇數輪取中間那個", () => {
    const x = run([r({ tokens: 5 }), r({ tokens: 100 }), r({ tokens: 7 })]);
    expect(x.stations[0].median_tokens).toBe(7);
  });
  it("全缺 token 的站中位數是 null", () => {
    expect(run([r({ tokens: null })]).stations[0].median_tokens).toBeNull();
  });
  it("中位數只取範圍內的輪", () => {
    const x = run([r({ tokens: 10 }), r({ tokens: 1000, at: NOW - 30 * 24 * H })], "7d");
    expect(x.stations[0].median_tokens).toBe(10);
  });
});

describe("最重的任務", () => {
  it("依任務加總，token 由多到少；沒有任務編號的輪不算", () => {
    const x = run([
      r({ task: 1, tokens: 10, cost: 1 }),
      r({ task: 1, tokens: 20, cost: 2 }),
      r({ task: 2, tokens: 50, cost: 5 }),
      r({ task: null, tokens: 9999 }),
    ]);
    expect(x.tasks.map((t) => [t.task, t.tokens, t.cost, t.rounds])).toEqual([
      [2, 50, 5, 1],
      [1, 30, 3, 2],
    ]);
  });
  it("站別對不到的輪只要有任務編號也算", () => {
    expect(run([r({ station: null, task: 4 })]).tasks[0].task).toBe(4);
  });
  it("同數取編號小的在前；token 是 null 排最後", () => {
    const x = run([
      r({ task: 9, tokens: null }),
      r({ task: 5, tokens: 10 }),
      r({ task: 3, tokens: 10 }),
      r({ task: 1, tokens: 1 }),
    ]);
    expect(x.tasks.map((t) => t.task)).toEqual([3, 5, 1, 9]);
    expect(x.tasks[3]).toMatchObject({ tokens: null, has_missing: true });
  });
  it("缺 token 或缺金額標 has_missing，缺的不加", () => {
    const t = run([r({ tokens: 10, cost: null }), r({ tokens: 5, cost: 2 })]).tasks[0];
    expect(t).toMatchObject({ tokens: 15, cost: 2, has_missing: true });
    expect(run([r()]).tasks[0].has_missing).toBe(false);
  });
  it("最多 10 筆，不到 10 筆不湊", () => {
    const many = Array.from({ length: 12 }, (_, i) => r({ task: i + 1, tokens: 100 - i }));
    expect(run(many).tasks).toHaveLength(10);
    expect(run(many.slice(0, 3)).tasks).toHaveLength(3);
  });
});

describe("特別重的輪", () => {
  const base = (t: number, task = 1) => r({ tokens: t, task });
  it("剛好 2 倍算，不到不算；中位數含被判斷的那一輪", () => {
    // 中位數 10（10, 10, 20）。
    const x = run([base(10), base(10, 2), base(20, 3)]);
    expect(x.heavy.map((h) => h.task)).toEqual([3]);
    expect(x.heavy[0].ratio).toBe(2);
    expect(run([base(10), base(10, 2), base(19, 3)]).heavy).toEqual([]);
  });
  it("倍數用的是各站占比顯示的同一個中位數", () => {
    const x = run([base(10), base(10, 2), base(40, 3)]);
    const med = x.stations[0].median_tokens as number;
    expect(x.heavy[0].ratio).toBe(40 / med);
  });
  it("不要求同一筆任務有 3 輪", () => {
    expect(run([base(10), base(10, 2), base(100, 3)]).heavy).toHaveLength(1);
  });
  it("ratio 改 3 結果跟著變", () => {
    const rounds = [base(10), base(10, 2), base(25, 3)];
    expect(run(rounds, "all", 2).heavy).toHaveLength(1);
    expect(run(rounds, "all", 3).heavy).toHaveLength(0);
  });
  it("中位數 0 或 null 整站不判斷", () => {
    expect(run([base(0), base(0, 2), base(0, 3), base(5, 4)]).heavy).toEqual([]);
    expect(run([r({ tokens: null }), r({ tokens: null })]).heavy).toEqual([]);
  });
  it("缺任務編號、缺站別、缺 token 的輪不判斷", () => {
    const x = run([
      base(10),
      base(10, 2),
      r({ task: null, tokens: 100 }),
      r({ station: null, tokens: 100 }),
      r({ tokens: null }),
    ]);
    expect(x.heavy).toEqual([]);
  });
  it("token 由多到少，最多 10 筆", () => {
    const rounds = [...Array.from({ length: 30 }, (_, i) => base(10, i + 1)), ...Array.from({ length: 12 }, (_, i) => base(1000 + i, 100 + i))];
    const x = run(rounds);
    expect(x.heavy).toHaveLength(10);
    expect(x.heavy[0].tokens).toBe(1011);
  });
  it("沒有特別重的輪是空陣列", () => {
    expect(run([base(10), base(10, 2)]).heavy).toEqual([]);
  });
});

describe("細節：來回次數與重讀占幾成", () => {
  it("任務：來回次數加總、有值的才加；全缺是 null", () => {
    const x = run([r({ task: 1, turns: 3 }), r({ task: 1, turns: null }), r({ task: 1, turns: 4 }), r({ task: 2 })]);
    const by = Object.fromEntries(x.tasks.map((t) => [t.task, t]));
    expect(by[1].turns).toBe(7);
    expect(by[2].turns).toBeNull();
  });
  it("任務：重讀只加總兩個都有的輪再相除，四捨五入", () => {
    const x = run([
      r({ task: 1, prompt: 100, cache_read: 50 }),
      r({ task: 1, prompt: 100, cache_read: 25 }),
      r({ task: 1, prompt: 1000, cache_read: null }),
      r({ task: 1, prompt: null, cache_read: 999 }),
    ]);
    expect(x.tasks[0].cache_pct).toBe(38); // 75 / 200 = 37.5
  });
  it("沒有這樣的輪、或輸入 token 是 0，是 null", () => {
    expect(run([r({ prompt: null, cache_read: 5 })]).tasks[0].cache_pct).toBeNull();
    expect(run([r({ prompt: 0, cache_read: 0 })]).tasks[0].cache_pct).toBeNull();
  });
  it("輪：特別重的輪帶自己的來回次數與重讀", () => {
    const x = run([
      r({ tokens: 10, task: 1 }),
      r({ tokens: 10, task: 2 }),
      r({ tokens: 10, task: 5 }),
      r({ tokens: 50, task: 3, turns: 9, prompt: 200, cache_read: 150 }),
      r({ tokens: 50, task: 4 }),
    ]);
    expect(x.heavy.find((h) => h.task === 3)).toMatchObject({ turns: 9, cache_pct: 75 });
    expect(x.heavy.find((h) => h.task === 4)).toMatchObject({ turns: null, cache_pct: null });
  });
});

describe("監控上一次跑", () => {
  const mon = (at: number, result: WhereRound["result"] = "success") =>
    r({ skill: "fac-monitor", station: null, task: null, at, result });
  it("取全部輪裡最後一輪，不隨範圍變", () => {
    const old = NOW - 30 * 24 * H;
    const rounds = [mon(old - H, "failure"), mon(old)];
    for (const range of ["24h", "7d", "all"] as const) {
      expect(run(rounds, range).monitor).toEqual({ state: "ok", at: new Date(old).toISOString(), result: "success" });
    }
  });
  it("沒有 fac-monitor 的輪是 none", () => {
    expect(run([r()]).monitor).toEqual({ state: "none" });
  });
});

describe("與「偏高」並存", () => {
  it("這一區的字樣不含「偏高」", () => {
    const x = run([r({ tokens: 10 }), r({ tokens: 10, task: 2 }), r({ tokens: 99, task: 3 })]);
    expect(JSON.stringify(x)).not.toContain("偏高");
  });
});
