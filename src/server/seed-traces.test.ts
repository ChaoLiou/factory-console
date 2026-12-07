import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { Station, Task } from "../shared/model.ts";
import { createApp } from "./app.ts";
import { createLineContext } from "./main.ts";
import { createSeedSource } from "./source/seed.ts";

// CONSOLE_SOURCE=seed 的預覽讀 seed/traces/。這裡走真的 createLineContext 與路由，
// 檢查合成的動作紀錄在各站落到對的地方（design 第 6 節 T5）。
const ROOT = resolve(import.meta.dirname, "..", "..");
const PORT = 4870;

async function tasks(): Promise<Map<number, Task>> {
  const app = createApp({
    port: PORT,
    repo: "a/b",
    source: "seed",
    hasCredential: () => false,
    webRoot: "/nonexistent",
    reader: createSeedSource(join(ROOT, "seed")),
    line: createLineContext({ source: "seed", local_path: ROOT }, ROOT),
  });
  const res = await app.request("/api/tasks", { headers: { Host: `127.0.0.1:${PORT}` } });
  const body = (await res.json()) as { tasks: Task[] };
  return new Map(body.tasks.map((t) => [t.number, t]));
}

const trace = (t: Task | undefined, station: Station) => t?.line.stations.find((s) => s.station === station)?.trace ?? null;

describe("seed/traces 在預覽（seed 模式）裡", () => {
  it("零輪的站 trace 是 null，有紀錄的站有值", async () => {
    const all = await tasks();
    expect(trace(all.get(101), "規格")).toBeNull();
    expect(trace(all.get(101), "分辨")?.summary.rounds).toBe(1);
    expect(trace(all.get(101), "實作")).toBeNull();
  });

  it("一站 13 輪，失敗 3 輪，repeated_failure 為真，no-result 不算失敗", async () => {
    const t = trace((await tasks()).get(112), "實作");
    expect(t?.summary.rounds).toBe(13);
    expect(t?.summary.failed_rounds).toBe(3);
    expect(t?.repeated_failure).toBe(true);
    expect(t?.rounds.some((r) => r.result === "other")).toBe(true);
    expect(t?.rounds.some((r) => r.tokens_high || r.duration_high)).toBe(false);
  });

  it("偏高：實作站最後一輪 token 偏高；審查站那一輪費用是中位數數倍，但不標", async () => {
    const all = await tasks();
    const impl = trace(all.get(102), "實作");
    expect(impl?.rounds.filter((r) => r.tokens_high).length).toBe(1);
    expect(impl?.summary.rounds).toBe(4);
    expect(trace(all.get(102), "審查")).toBeNull();
    const review = trace(all.get(109), "審查");
    expect(review?.summary.rounds).toBe(3);
    const costs = review!.rounds.map((r) => r.cost as number).sort((a, b) => a - b);
    expect(costs[2]).toBeGreaterThanOrEqual(costs[1]! * 2);
    expect(review?.rounds.some((r) => r.tokens_high || r.duration_high)).toBe(false);
    for (const r of review!.rounds) expect(Object.keys(r).filter((k) => k.endsWith("_high")).sort()).toEqual(["duration_high", "tokens_high"]);
  });

  it("時間偏高但 token 不高：只有 duration_high（任務 108 實作站最後一輪）", async () => {
    const t = trace((await tasks()).get(108), "實作");
    expect(t?.rounds.map((r) => r.duration_high)).toEqual([false, false, false, true]);
    expect(t?.rounds.some((r) => r.tokens_high)).toBe(false);
    expect(t?.summary.duration_ms).toBe(2_400_000);
  });

  it("token 與時間都偏高：同一輪兩個都標（任務 109 實作站最後一輪）", async () => {
    const last = trace((await tasks()).get(109), "實作")?.rounds.at(-1);
    expect(last?.tokens_high).toBe(true);
    expect(last?.duration_high).toBe(true);
  });

  it("缺時間：那一輪是 null，總計不含它並記一輪（任務 110 實作站）", async () => {
    const t = trace((await tasks()).get(110), "實作");
    expect(t?.rounds.map((r) => r.duration_ms)).toEqual([300_000, null, 300_000]);
    expect(t?.summary.duration_ms).toBe(600_000);
    expect(t?.summary.duration_missing).toBe(1);
    expect(t?.rounds.some((r) => r.duration_high)).toBe(false);
  });

  it("不到一秒：duration_ms 是 400，不是缺（任務 113 實作站）", async () => {
    const t = trace((await tasks()).get(113), "實作");
    expect(t?.rounds[1]?.duration_ms).toBe(400);
    expect(t?.summary.duration_missing).toBe(0);
  });

  it("只有兩輪：時間相差數倍也不判斷（任務 115 實作站）", async () => {
    const t = trace((await tasks()).get(115), "實作");
    expect(t?.summary.rounds).toBe(2);
    expect(t?.rounds.map((r) => r.duration_ms)).toEqual([120_000, 600_000]);
    expect(t?.rounds.some((r) => r.duration_high)).toBe(false);
  });

  it("被擋過的一輪：blocked 大於 0，而且有被擋的工具呼叫", async () => {
    const all = await tasks();
    expect(trace(all.get(103), "實作")).toBeNull();
    const round = trace(all.get(103), "規格")?.rounds[0];
    expect(round?.blocked).toBe(2);
    expect(round?.tools.some((x) => x.denied)).toBe(true);
  });

  it("缺欄位的一輪是 null，不是 0", async () => {
    const t = trace((await tasks()).get(104), "分辨");
    const r = t?.rounds[0];
    expect(r?.tokens).toBeNull();
    expect(r?.cost).toBeNull();
    expect(r?.model).toBeNull();
    expect(t?.summary.tokens).toBeNull();
    expect(t?.summary.tokens_missing).toBe(1);
  });

  it("很長的輸入在 server 截斷成 300 字元，HTML 的字原樣留著", async () => {
    const tool = trace((await tasks()).get(105), "分辨")?.rounds[0]?.tools[0];
    expect(tool?.input_truncated).toBe(true);
    expect(Array.from(tool?.input ?? "")).toHaveLength(300);
    expect(tool?.input).toContain("<b>x</b>");
  });

  it("一輪沒有工具呼叫", async () => {
    expect(trace((await tasks()).get(106), "分辨")?.rounds[0]?.tools).toEqual([]);
  });

  it("#112 實作站 13 輪裡，3 輪帶工具呼叫（1、2、3 筆），其餘 10 輪是空的，輪的其他欄位不變", async () => {
    const rounds = trace((await tasks()).get(112), "實作")?.rounds ?? [];
    expect(rounds).toHaveLength(13);
    const counts = rounds.map((r) => r.tools.length);
    expect(counts.some((n) => n === 1)).toBe(true);
    expect(counts.some((n) => n >= 2)).toBe(true);
    expect(counts.some((n) => n === 0)).toBe(true);
    expect(counts.filter((n) => n > 0)).toHaveLength(3);
    const tools = rounds.flatMap((r) => r.tools);
    expect(tools).toHaveLength(6);
    expect(tools.some((x) => x.denied)).toBe(true);
    expect(tools.some((x) => x.input_truncated)).toBe(true);
    for (const r of rounds) expect(r.blocked).toBe(r.tools.filter((x) => x.denied).length);

    expect(rounds.map((r) => r.tokens)).toEqual([82000, 91000, 76000, 88000, 70000, 95000, 83000, 79000, 90000, 85000, 77000, 92000, 81000]);
    expect(rounds.map((r) => r.cost)).toEqual([0.55, 0.61, 0.5, 0.58, 0.48, 0.64, 0.56, 0.52, 0.6, 0.57, 0.51, 0.62, 0.54]);
    expect(rounds.map((r) => r.result)).toEqual([
      "success", "success", "success", "failure", "failure", "success", "other",
      "success", "failure", "success", "success", "success", "success",
    ]);
    expect(rounds.map((r) => r.model)).toEqual(rounds.map((_, i) => (i === 6 ? "example-model-b" : "example-model-a")));
    expect(rounds.map((r) => r.duration_ms)).toEqual(rounds.map(() => 300_000));
  });

  it("不屬於八站的 skill 被丟掉，壞檔不出現在任何一站", async () => {
    const all = await tasks();
    for (const s of all.get(107)?.line.stations ?? []) expect(s.trace).toBeNull();
    const rounds = [...all.values()].flatMap((t) => t.line.stations.flatMap((s) => s.trace?.rounds ?? []));
    expect(rounds.some((r) => r.id.startsWith("c999"))).toBe(false);
    expect(rounds.some((r) => r.id.startsWith("b107"))).toBe(false);
  });

  it("屬於別筆任務的 span 只出現在那一筆下面，不混進放它的檔案所屬的任務", async () => {
    const all = await tasks();
    expect(trace(all.get(108), "分辨")?.rounds.map((r) => r.id)).toEqual(["f105000000000003"]);
    expect(trace(all.get(105), "分辨")?.rounds.map((r) => r.id)).toEqual(["f105000000000001"]);
  });
});
