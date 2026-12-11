// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { MantineProvider } from "@mantine/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { MachineUsage, UsageResponse } from "../../shared/model.ts";
import { MachineCard } from "./MachineCard.tsx";
import { UsagePage } from "./UsagePage.tsx";

const html = (n: unknown): string => renderToStaticMarkup(createElement(MantineProvider, null, n as never));
type Ok = Extract<MachineUsage, { ok: true }>;
const mk = (o: { now?: number | null; avg?: number | null; minutes?: number; mem?: number }): MachineUsage => ({
  ok: true,
  cpu: { now: o.now === undefined ? 40 : o.now, avg: o.avg === undefined ? 41 : o.avg, minutes: o.minutes ?? 5 },
  memory: { percent: o.mem ?? 52, used_gb: 4.1, total_gb: 7.8 },
});
const card = (machine: MachineUsage | undefined, stale = false): string =>
  html(createElement(MachineCard, { machine, stale }));

describe("MachineCard", () => {
  it("(a) 三種結論各自的字與顏色類別", () => {
    const ok = card(mk({}));
    expect(ok).toContain("有餘裕");
    expect(ok).toContain("machine-ok");
    const warn = card(mk({ avg: 84, mem: 71 }));
    expect(warn).toContain("快滿");
    expect(warn).toContain("machine-warn");
    expect(warn).toContain("CPU");
    const full = card(mk({ avg: 97, mem: 96 }));
    expect(full).toContain("滿了");
    expect(full).toContain("machine-full");
    expect(full).toContain("CPU");
    expect(full).toContain("記憶體");
  });
  it("(b) avg 是 null 時 CPU 寫還在量，結論依記憶體", () => {
    const h = card(mk({ now: 22, avg: null, minutes: 0, mem: 85 }));
    expect(h).toContain("還在量");
    expect(h).toContain("結論只依記憶體");
    expect(h).toContain("快滿");
  });
  it("(c) minutes 是 3 時寫只有 3 分鐘的資料", () => {
    expect(card(mk({ minutes: 3 }))).toContain("只有 3 分鐘的資料");
    expect(card(mk({ minutes: 5 }))).not.toContain("只有");
  });
  it("(d) ok:false 與缺 machine 寫失敗，不出現 % 與有餘裕", () => {
    for (const m of [{ ok: false } as MachineUsage, undefined]) {
      const h = card(m);
      expect(h).toContain("機器用量讀取失敗");
      expect(h).not.toContain("%");
      expect(h).not.toContain("有餘裕");
      expect(h).toContain("machine-fail");
    }
  });
  it("(e) stale 時仍畫上一次的百分比並寫出失敗", () => {
    const h = card(mk({ avg: 41, mem: 52 }), true);
    expect(h).toContain("52%");
    expect(h).toContain("重讀失敗");
  });
  it("(f) 一塊失敗時另外四張卡照畫", () => {
    const usage = {
      cooldown: { ok: true, minutes_left: 0 },
      workers: { ok: true, runs: [] },
      quota: { rest: { state: "none" }, graphql: { state: "none" } },
      claude: { ok: false, today: { cost: 0, tokens: 0 }, avg7: null },
      machine: { ok: false },
    } as unknown as UsageResponse;
    const h = html(createElement(UsagePage, { state: { usage, stale: false }, tasks: [] }));
    expect(h).toContain("機器用量讀取失敗");
    expect(h).toContain("GitHub 額度");
    expect(h).toContain("動作紀錄讀取失敗");
    expect(h.match(/aria-label="機器"/g)?.length).toBe(1);
  });
  it("(g) 沒有 button、沒有 setInterval／setTimeout", () => {
    expect(card(mk({}))).not.toContain("<button");
    expect(card({ ok: false })).not.toContain("<button");
    const src = readFileSync("src/web/usage/MachineCard.tsx", "utf8");
    expect(src).not.toMatch(/setInterval|setTimeout/);
  });
  it("(h) 數字元素套用等寬類別", () => {
    const h = card(mk({ now: 40, avg: 41, mem: 52 }));
    expect(h).toMatch(/class="[^"]*tabular-nums[^"]*"[^>]*>40%/);
    expect(h).toMatch(/class="[^"]*tabular-nums[^"]*"[^>]*>52%/);
    expect(h).toContain("4.1 / 7.8 GB");
  });
  it("(i) 有標題，結論是文字，圓點是裝飾", () => {
    const h = card(mk({}));
    expect(h).toContain('aria-label="機器"');
    expect(h).toContain("機器");
    expect(h).toMatch(/machine-dot[^>]*aria-hidden="true"/);
    expect(h).toContain("分給 WSL 的那一份");
  });
  it("進度條與兩個百分比", () => {
    const h = card(mk({ now: 40, avg: 41, mem: 52 }));
    expect(h.match(/role="progressbar"/g)?.length).toBe(2);
    expect(h).toContain("近 5 分鐘平均");
  });
  it("型別：Ok 取得", () => {
    const m = mk({}) as Ok;
    expect(m.cpu.avg).toBe(41);
  });
});
