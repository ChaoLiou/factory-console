// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { MantineProvider } from "@mantine/core";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Task, UsageResponse } from "../../shared/model.ts";
import { MainNav } from "../nav/NavBar.tsx";
import { navModel } from "../nav/navModel.ts";
import { neededKeys } from "../load/pageNeeds.ts";
import { parseRoute } from "../route.ts";
import { usageUrl } from "./api.ts";
import { ClaudeCard } from "./ClaudeCard.tsx";
import { hhmm, percentVsAvg } from "./format.ts";
import { QuotaCard } from "./QuotaCard.tsx";
import { StatusCard } from "./StatusCard.tsx";
import { statusLine } from "./statusLine.ts";
import { useUsageOnTick } from "./useUsageOnTick.ts";
import { WorkersCard } from "./WorkersCard.tsx";

const html = (n: unknown): string => renderToStaticMarkup(createElement(MantineProvider, null, n as never));
const ok = { ok: true, minutes_left: 0 };
const run = (task: number, station: string) => ({ task, station: station as never, started_at: "2026-12-04T10:00:00Z" });

describe("路由與導覽", () => {
  it("parseRoute 認 #/usage 與結尾斜線", () => {
    expect(parseRoute("#/usage")).toEqual({ page: "usage" });
    expect(parseRoute("#/usage/")).toEqual({ page: "usage" });
  });
  it("navModel 回 current usage；pageNeeds 回 []", () => {
    expect(navModel({ page: "usage" }).current).toBe("usage");
    expect(neededKeys({ page: "usage" })).toEqual([]);
  });
  it("第六格是用量，只有在用量頁帶 aria-current", () => {
    const on = html(createElement(MainNav, { current: "usage", tasks: [] }));
    expect(on.match(/<a /g)?.length).toBe(6);
    expect(on).toMatch(/aria-current="page"[^>]*>|<a [^>]*href="#\/usage"/);
    expect(on.match(/aria-current="page"/g)?.length).toBe(1);
    expect(on.lastIndexOf("用量")).toBeGreaterThan(on.indexOf("前情知識"));
    expect(html(createElement(MainNav, { current: "home", tasks: [] }))).not.toContain('aria-current="page"><span class="nav-label">用量');
  });
  it("手機外殼的導覽沒有用量", () => {
    const src = readFileSync("src/web/mobile/MobileShell.tsx", "utf8");
    expect(src).not.toContain("用量");
  });
});

describe("statusLine", () => {
  const w = { ok: true, runs: [] };
  it("優先順序：冷卻 > 工人 > 等你 > 閒置", () => {
    const busy = { ok: true, runs: [run(1, "實作")] };
    expect(statusLine({ cooldown: { ok: true, minutes_left: 3 }, workers: busy, waitingCount: 2 }).text).toContain("冷卻中");
    expect(statusLine({ cooldown: ok, workers: busy, waitingCount: 2 }).kind).toBe("running");
    expect(statusLine({ cooldown: ok, workers: w, waitingCount: 2 })).toEqual({ text: "2 筆在等你", kind: "warning" });
    expect(statusLine({ cooldown: ok, workers: w, waitingCount: 0 }).kind).toBe("idle");
  });
  it("冷卻剩 13 分鐘寫還要 13 分鐘", () => {
    expect(statusLine({ cooldown: { ok: true, minutes_left: 13 }, workers: w, waitingCount: 0 }).text).toBe("冷卻中，還要 13 分鐘");
  });
  it("讀不到的塊寫出名字，不是閒置", () => {
    const a = statusLine({ cooldown: { ok: false, minutes_left: 0 }, workers: w, waitingCount: 0 });
    expect(a.text).toContain("冷卻");
    expect(a.kind).not.toBe("idle");
    const b = statusLine({ cooldown: ok, workers: { ok: false, runs: [] }, waitingCount: 0 });
    expect(b.text).toContain("派工紀錄");
    expect(b.kind).not.toBe("idle");
  });
  it("等你的筆數讀不到寫任務清單讀不到，不寫 0", () => {
    const s = statusLine({ cooldown: ok, workers: w, waitingCount: null });
    expect(s.text).toBe("任務清單讀不到");
    expect(s.kind).not.toBe("idle");
  });
});

describe("format", () => {
  it("百分比四捨五入；平均 ≤ 0 回 null", () => {
    expect(percentVsAvg(1.2, 1.0)).toBe("+20%");
    expect(percentVsAvg(0.8, 1.0)).toBe("-20%");
    expect(percentVsAvg(1, 0)).toBeNull();
  });
});

describe("useUsageOnTick", () => {
  it("原始碼沒有 setInterval、setTimeout", () => {
    const src = readFileSync("src/web/usage/useUsageOnTick.ts", "utf8");
    expect(src).not.toMatch(/setInterval|setTimeout/);
  });
  it("第二次讀失敗仍回第一次的資料與 stale", async () => {
    const first = { cooldown: ok } as unknown as UsageResponse;
    const seq: (UsageResponse | null)[] = [first, null];
    let i = 0;
    const fetcher = (() => Promise.resolve(seq[i++] ?? null)) as never;
    let latest: ReturnType<typeof useUsageOnTick> | null = null;
    function Probe({ tick }: { tick: number }) {
      latest = useUsageOnTick(true, tick, fetcher);
      return null;
    }
    const el = document.createElement("div");
    const root = createRoot(el);
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    await act(async () => root.render(createElement(Probe, { tick: 1 })));
    expect(latest!.usage).toBe(first);
    expect(latest!.stale).toBe(false);
    await act(async () => root.render(createElement(Probe, { tick: 2 })));
    expect(latest!.usage).toBe(first);
    expect(latest!.stale).toBe(true);
    await act(async () => root.unmount());
  });
  it("usageUrl 只放行列出的值", () => {
    expect(usageUrl("?seed-usage=cooldown,evil")).toBe("/api/usage?seed-usage=cooldown");
    expect(usageUrl("?seed-usage=evil")).toBe("/api/usage");
    expect(usageUrl("")).toBe("/api/usage");
  });
});

describe("狀態卡與工人卡", () => {
  const tasks = [{ number: 1, title: "標題一" }] as unknown as Task[];
  const wk = (runs: UsageResponse["workers"]["runs"], limit: number | null = 4) => ({ ok: true, runs, limit });
  const card = (w: UsageResponse["workers"]) => html(createElement(WorkersCard, { workers: w, tasks, stale: false }));
  it("沒有工人 0 / 4", () => {
    const h = card(wk([]));
    expect(h).toContain("沒有工人在跑");
    expect(h.replace(/<!-- -->/g, "")).toContain("0 / 4");
  });
  it("12 個只列 5 列，另外 7 個", () => {
    const h = card(wk(Array.from({ length: 12 }, (_, i) => run(i + 1, "實作"))));
    expect(h.match(/data-worker/g)?.length).toBe(5);
    expect(h.replace(/<!-- -->/g, "")).toContain("另外 7 個在跑");
  });
  it("四站各一個 4 / 4，分辨與上線不進 n", () => {
    const four = [run(1, "實作"), run(2, "審查"), run(3, "驗證"), run(4, "規格")];
    expect(card(wk(four)).replace(/<!-- -->/g, "")).toContain("4 / 4");
    expect(card(wk([run(1, "分辨"), run(2, "上線")])).replace(/<!-- -->/g, "")).toContain("0 / 4");
  });
  it("limit null 寫？；找不到標題只寫編號", () => {
    const h = card(wk([run(9, "實作")], null)).replace(/<!-- -->/g, "");
    expect(h).toContain("1 / ？");
    expect(h).toContain("#9");
  });
  it("workers.ok 為假寫讀取失敗", () => {
    const h = card({ ok: false, runs: [], limit: 4 });
    expect(h).toContain("派工紀錄讀取失敗");
    expect(h).not.toContain("沒有工人在跑");
  });
  it("長標題帶 truncate；狀態卡與工人卡沒有 button", () => {
    const long = [{ number: 1, title: "長".repeat(100) }] as unknown as Task[];
    const h = html(createElement(WorkersCard, { workers: wk([run(1, "實作")]), tasks: long, stale: false }));
    expect(h).toContain("長".repeat(100));
    expect(h).toMatch(/mantine-Text-root[^"]*"[^>]*|data-truncate/);
    expect(h).not.toContain("<button");
    expect(html(createElement(StatusCard, { line: { text: "x", kind: "idle" }, stale: false }))).not.toContain("<button");
  });
});

describe("額度卡與 Claude 卡", () => {
  const ln = (remaining: number) => ({ state: "ok" as const, remaining, limit: 5000, reset_at: "2026-12-04T12:30:00Z" });
  const q = (rest: UsageResponse["quota"]["rest"], graphql: UsageResponse["quota"]["graphql"] = { state: "none" }) =>
    html(createElement(QuotaCard, { quota: { rest, graphql }, stale: false }));
  it("500 沒警示，499 低於 500，0 已用完", () => {
    expect(q(ln(500))).not.toMatch(/低於 500|已用完/);
    expect(q(ln(499))).toContain("低於 500");
    expect(q(ln(0))).toContain("已用完");
  });
  it("兩條互相獨立", () => {
    const h = q(ln(4000), { state: "none" });
    expect(h).toContain("還沒有資料");
    expect(h).not.toContain("已用完");
    expect(q({ state: "failed" }, ln(100))).toContain("額度讀取失敗");
  });
  it("GraphQL 有「截至 HH:mm」，REST 沒有", () => {
    const asOf = "2026-12-04T11:58:00Z";
    const withAsOf = (remaining: number, stale?: boolean) => ({ ...ln(remaining), as_of: asOf, ...(stale ? { stale } : {}) });
    const h = q(ln(4000), withAsOf(4000));
    expect(h).toContain(`截至 ${hhmm(asOf)}`);
    expect(h.match(/截至/g)).toHaveLength(1);
    expect(h).not.toContain("資料過舊");
    // REST 即使帶了 as_of 也不畫
    expect(q(withAsOf(4000), { state: "none" })).not.toContain("截至");
    // 沒有 as_of 不畫
    expect(q(ln(4000), ln(4000))).not.toContain("截至");
  });
  it("stale：資料過舊文字、數字與截至仍在，499 黃、0 紅", () => {
    const asOf = "2026-12-04T11:30:00Z";
    const g = (remaining: number) => ({ ...ln(remaining), as_of: asOf, stale: true });
    const h = q(ln(4000), g(4000));
    expect(h).toContain("資料過舊");
    expect(h).toContain("剩 4000 / 5000");
    expect(h).toContain(`截至 ${hhmm(asOf)}`);
    expect(q(ln(4000), g(499))).toContain("低於 500");
    expect(q(ln(4000), g(499))).toContain("資料過舊");
    expect(q(ln(4000), g(0))).toContain("已用完");
  });
  it("none、failed 沒有截至也沒有資料過舊", () => {
    for (const line of [{ state: "none" as const }, { state: "failed" as const }]) {
      const h = q(ln(4000), line);
      expect(h).not.toContain("截至");
      expect(h).not.toContain("資料過舊");
    }
  });
  const claude = (today: number, avg: number | null, okFlag = true) =>
    html(
      createElement(ClaudeCard, {
        claude: { ok: okFlag, today: { cost: today, tokens: 1000 }, avg7: avg === null ? null : { cost: avg, tokens: 900 } },
        stale: false,
      }),
    );
  it("+20%；avg7 null 沒有百分比", () => {
    expect(claude(1.2, 1.0)).toContain("+20%");
    const h = claude(1.2, null);
    expect(h).toContain("沒有可比的");
    expect(h).not.toContain("%");
    expect(h).toContain("依 API 定價換算，非帳單，也不是剩餘量");
  });
  it("claude.ok 為假不寫 $0.00；今天沒有輪寫 $0.00", () => {
    const bad = claude(0, null, false);
    expect(bad).toContain("動作紀錄讀取失敗");
    expect(bad).not.toContain("$0.00");
    expect(claude(0, 1)).toContain("$0.00");
  });
  it("stale 仍畫數字並寫出失敗；沒有 button；等寬數字 class", () => {
    const h = html(
      createElement(ClaudeCard, { claude: { ok: true, today: { cost: 2, tokens: 5 }, avg7: null }, stale: true }),
    );
    expect(h).toContain("$2.00");
    expect(h).toContain("重讀失敗");
    expect(h).toContain("tabular-nums");
    expect(h).not.toContain("<button");
    expect(q(ln(100))).not.toContain("<button");
  });
});
