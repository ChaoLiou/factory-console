// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { StationTrace, TraceRound, TraceToolCall } from "../../shared/model.ts";
import { FAIL_REPEAT_MIN, HIGH_FACTOR, HIGH_MIN_ROUNDS } from "../../shared/trace-rules.ts";
import { Providers } from "../Providers.tsx";
import { cleanupTestRoots, createTestRoot } from "../testRoots.ts";
import { TraceCard } from "./TraceCard.tsx";

beforeAll(() => {
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  vi.unstubAllGlobals();
  cleanupTestRoots();
  document.body.innerHTML = "";
  document.head.innerHTML = "";
});

const tool = (o: Partial<TraceToolCall> = {}): TraceToolCall => ({
  name: "Read",
  input: "SPEC.md",
  input_truncated: false,
  started_at: "2026-12-03T13:26:00.000Z",
  denied: false,
  failed: false,
  ...o,
});

const round = (o: Partial<TraceRound> = {}): TraceRound => ({
  id: "r1",
  started_at: "2026-12-03T13:25:00.000Z",
  result: "success",
  turns: 3,
  model: "sonnet-5-5",
  tokens: 41000,
  cost: 0.5,
  blocked: 0,
  duration_ms: 65000,
  tokens_high: false,
  duration_high: false,
  tools: [],
  ...o,
});

const trace = (rounds: TraceRound[], o: Partial<StationTrace> = {}): StationTrace => ({
  rounds,
  summary: {
    rounds: rounds.length,
    failed_rounds: rounds.filter((r) => r.result === "failure").length,
    tokens: 41000,
    tokens_missing: 0,
    cost: 0.5,
    cost_missing: 0,
    blocked: 0,
    blocked_missing: 0,
    duration_ms: 65000,
    duration_missing: 0,
    models: ["sonnet-5-5"],
  },
  repeated_failure: false,
  ...o,
});

async function mount(t: StationTrace | null): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  await act(async () => {
    createTestRoot(host).render(
      <Providers>
        <TraceCard trace={t} />
      </Providers>,
    );
  });
  return host;
}

const toggle = (host: HTMLElement, i = 0): HTMLButtonElement => {
  const b = host.querySelectorAll<HTMLButtonElement>("button[aria-expanded]")[i];
  if (!b) throw new Error("找不到展開的按鈕");
  return b;
};

describe("TraceCard 4.1：總計與逐輪", () => {
  it("null：只有「沒有動作紀錄」，沒有總計與規則說明", async () => {
    const host = await mount(null);
    expect(host.textContent).toContain("動作紀錄");
    expect(host.textContent).toContain("沒有動作紀錄");
    expect(host.textContent).not.toContain("共");
    expect(host.textContent).not.toContain("token");
    expect(host.textContent).not.toContain("偏高：");
    expect(host.textContent).not.toContain("失敗多次");
    expect(host.querySelector("button")).toBeNull();
  });

  it("標題兩行：主標題「動作紀錄」，副標題「共 N 輪」", async () => {
    const host = await mount(trace([round({ id: "a" }), round({ id: "b" })]));
    expect(host.textContent).toContain("動作紀錄");
    expect(host.textContent).toContain("共 2 輪");
  });

  it("總計：token 千分位、費用兩位小數、模型", async () => {
    const t = trace([round()]);
    t.summary.tokens = 1234567;
    t.summary.cost = 12.345;
    t.summary.models = ["a-1", "b-2"];
    const host = await mount(t);
    const total = host.querySelector('[data-part="summary"]')!.textContent!;
    expect(total).toContain("1,234,567");
    expect(total).toContain("$12.35");
    expect(total).toContain("a-1、b-2");
  });

  it("總計六格固定一排：容器是六欄的 grid，模型在它外面，時間在 token 旁邊", async () => {
    const host = await mount(trace([round()]));
    const grid = host.querySelector('[data-part="totals"]') as HTMLElement;
    expect(grid).not.toBeNull();
    const style = getComputedStyle(grid);
    expect(style.display).toBe("grid");
    expect(style.gridTemplateColumns).toBe("repeat(6, 1fr)");
    expect(grid.children.length).toBe(6);
    const labels = [...grid.children].map((c) => c.firstElementChild?.textContent);
    expect(labels).toEqual(["輪數", "失敗", "token", "時間", "費用", "被擋"]);
    expect(grid.textContent).not.toContain("模型");
    expect(host.querySelector('[data-part="summary"]')!.textContent).toContain("模型");
  });

  it("費用小於 0.01 顯示「小於 $0.01」", async () => {
    const t = trace([round({ cost: 0.004 })]);
    t.summary.cost = 0.004;
    const host = await mount(t);
    expect(host.querySelector('[data-part="summary"]')!.textContent).toContain("小於 $0.01");
    expect(host.querySelector('[data-part="rounds"]')!.textContent).toContain("小於 $0.01");
  });

  it("缺欄位顯示「沒有」而不是 0，並標「不含缺的 N 輪」", async () => {
    const r = round({ tokens: null, cost: null, model: null, turns: null, blocked: null });
    const t = trace([r]);
    t.summary = {
      ...t.summary,
      tokens: null,
      tokens_missing: 1,
      cost: null,
      cost_missing: 1,
      blocked: null,
      blocked_missing: 1,
      models: [],
    };
    const host = await mount(t);
    const total = host.querySelector('[data-part="summary"]')!.textContent!;
    expect(total).toContain("沒有");
    expect(total).toContain("不含缺的 1 輪");
    expect(total).not.toMatch(/token\s*0/);
    expect(total).not.toContain("$0");
    const row = host.querySelector('[data-part="rounds"]')!.textContent!;
    expect(row).toContain("沒有");
    expect(row).not.toMatch(/\$0/);
    expect(row).not.toMatch(/對話輪數\s*0/);
  });

  it("有缺的輪、總計不是 null：旁邊標「不含缺的 2 輪」", async () => {
    const t = trace([round(), round({ id: "b", tokens: null }), round({ id: "c", tokens: null })]);
    t.summary.tokens_missing = 2;
    const host = await mount(t);
    expect(host.querySelector('[data-part="summary"]')!.textContent).toContain("不含缺的 2 輪");
  });

  it("失敗多次的框：圖示、「失敗多次」、失敗輪數", async () => {
    const t = trace([round({ id: "a", result: "failure" }), round({ id: "b", result: "failure" })], {
      repeated_failure: true,
    });
    const host = await mount(t);
    const box = host.querySelector('[data-part="repeated-failure"]');
    expect(box).not.toBeNull();
    expect(box!.textContent).toContain("失敗多次");
    expect(box!.textContent).toContain("2 輪");
    expect(box!.querySelector("svg.tabler-icon-x")).not.toBeNull();
  });

  it("失敗多次的框：「失敗多次」與「這一站失敗」之間有分隔", async () => {
    const t = trace([round({ id: "a", result: "failure" }), round({ id: "b", result: "failure" })], {
      repeated_failure: true,
    });
    const host = await mount(t);
    const box = host.querySelector('[data-part="repeated-failure"]');
    expect(box!.textContent).toMatch(/失敗多次\s+這一站失敗/);
  });

  it("repeated_failure 為假：沒有那個框", async () => {
    const host = await mount(trace([round({ result: "failure" })]));
    expect(host.querySelector('[data-part="repeated-failure"]')).toBeNull();
  });

  it("偏高：標在對的欄位旁，有圖示與「偏高」，沒標的列沒有", async () => {
    const host = await mount(
      trace([
        round({ id: "a", tokens_high: true }),
        round({ id: "b", duration_high: true }),
        round({ id: "c" }),
        round({ id: "d", tokens_high: true, duration_high: true }),
      ]),
    );
    const rows = host.querySelectorAll('[data-part="round"]');
    const high = (i: number) => rows[i]!.querySelectorAll('[data-flag="high"]');
    // 只有 token 偏高：token 旁有，時間旁沒有
    expect(high(0)).toHaveLength(1);
    expect(high(0)[0]!.textContent).toContain("偏高");
    expect(high(0)[0]!.querySelector("svg.tabler-icon")).not.toBeNull();
    expect(high(0)[0]!.closest('[data-col="tokens"]')).not.toBeNull();
    // 只有時間偏高：時間旁有，token 旁沒有
    expect(high(1)).toHaveLength(1);
    expect(high(1)[0]!.closest('[data-col="duration"]')).not.toBeNull();
    expect(rows[1]!.querySelector('[data-col="tokens"] [data-flag="high"]')).toBeNull();
    expect(high(2)).toHaveLength(0);
    // 兩個都偏高：各自旁邊
    expect(high(3)).toHaveLength(2);
    // 費用旁永遠沒有
    for (let i = 0; i < 4; i++) expect(rows[i]!.querySelector('[data-col="cost"] [data-flag="high"]')).toBeNull();
  });

  it("時間格式：五種", async () => {
    const ms = [null, 999, 45900, 125000, 3725000];
    const host = await mount(trace(ms.map((d, i) => round({ id: `d${i}`, duration_ms: d }))));
    const cols = [...host.querySelectorAll('[data-part="round"] [data-col="duration"]')].map((e) => e.textContent!.replace(/\s+/g, " ").trim());
    expect(cols).toEqual(["沒有", "不到 1 秒", "45 秒", "2 分 5 秒", "1 時 2 分"]);
    expect(cols[0]).not.toMatch(/0/);
  });

  it("時間格式：邊界", async () => {
    const ms = [0, 1000, 59999, 60000, 3599999, 3600000];
    const host = await mount(trace(ms.map((d, i) => round({ id: `d${i}`, duration_ms: d }))));
    const cols = [...host.querySelectorAll('[data-part="round"] [data-col="duration"]')].map((e) => e.textContent!.replace(/\s+/g, " ").trim());
    expect(cols).toEqual(["不到 1 秒", "1 秒", "59 秒", "1 分 0 秒", "59 分 59 秒", "1 時 0 分"]);
  });

  it("總計：時間加總與缺的輪數", async () => {
    const t = trace([round(), round({ id: "b", duration_ms: null })]);
    t.summary.duration_ms = 65000;
    t.summary.duration_missing = 1;
    const host = await mount(t);
    const totals = host.querySelector('[data-part="totals"]')!;
    const cell = [...totals.children].find((c) => c.firstElementChild?.textContent === "時間")!;
    expect(cell.textContent).toContain("1 分 5 秒");
    expect(cell.textContent).toContain("不含缺的 1 輪");
  });

  it("總計：一站全缺時間顯示「沒有」", async () => {
    const t = trace([round({ duration_ms: null })]);
    t.summary.duration_ms = null;
    t.summary.duration_missing = 1;
    const host = await mount(t);
    const cell = [...host.querySelector('[data-part="totals"]')!.children].find((c) => c.firstElementChild?.textContent === "時間")!;
    expect(cell.textContent).toContain("沒有");
  });

  it("規則說明寫時間，不提費用", async () => {
    const host = await mount(trace([round()]));
    const rules = host.querySelector('[data-part="rules"]')!.textContent!;
    expect(rules).toContain("時間");
    expect(rules).not.toContain("費用");
  });

  it("費用與 token 的顯示不變：位置在時間之後", async () => {
    const host = await mount(trace([round({ tokens: 41000, cost: 0.5 })]));
    const row = host.querySelector('[data-part="round"]')!;
    const cols = [...row.querySelectorAll("[data-col]")].map((e) => e.getAttribute("data-col"));
    expect(cols.indexOf("tokens")).toBeLessThan(cols.indexOf("duration"));
    expect(cols.indexOf("duration")).toBeLessThan(cols.indexOf("cost"));
    expect(row.querySelector('[data-col="tokens"]')!.textContent).toBe("41,000");
    expect(row.querySelector('[data-col="cost"]')!.textContent).toBe("$0.50");
  });

  it("被擋大於 0 的列標「被擋 N 次」，0 的不標", async () => {
    const host = await mount(trace([round({ id: "a", blocked: 2 }), round({ id: "b", blocked: 0 })]));
    const rows = host.querySelectorAll('[data-part="round"]');
    expect(rows[0]!.textContent).toContain("被擋 2 次");
    expect(rows[0]!.querySelector('[data-flag="blocked"] svg.tabler-icon')).not.toBeNull();
    expect(rows[1]!.textContent).not.toContain("被擋");
  });

  it("結果三種各有不同的圖示與不同的文字", async () => {
    const host = await mount(
      trace([round({ id: "a", result: "success" }), round({ id: "b", result: "failure" }), round({ id: "c", result: "other" })]),
    );
    const outs = [...host.querySelectorAll('[data-part="round"] [data-result]')];
    expect(outs).toHaveLength(3);
    // 成功、失敗是圖示；「其他」沒有同義圖示，仍是文字符號
    const icons = outs.map((o) => o.querySelector("svg.tabler-icon")?.getAttribute("class") ?? o.querySelector("[data-icon]")?.textContent);
    expect(icons[0]).toContain("tabler-icon-check");
    expect(icons[1]).toContain("tabler-icon-x");
    const texts = outs.map((o) => o.textContent);
    expect(icons.every((i) => !!i)).toBe(true);
    expect(new Set(icons).size).toBe(3);
    expect(new Set(texts).size).toBe(3);
    expect(texts.join("")).toContain("成功");
    expect(texts.join("")).toContain("失敗");
    expect(texts.join("")).toContain("其他");
  });

  it("規則說明的數字等於 trace-rules.ts 的常數", async () => {
    const host = await mount(trace([round()]));
    const rules = host.querySelector('[data-part="rules"]')!.textContent!;
    expect(rules).toContain(`${FAIL_REPEAT_MIN} 輪`);
    expect(rules).toContain(`${HIGH_MIN_ROUNDS} 輪`);
    expect(rules).toContain(`${HIGH_FACTOR} 倍`);
  });

  it("時間是 UTC 絕對時間，沒有「分鐘前」", async () => {
    const host = await mount(trace([round({ started_at: "2026-12-03T13:25:00.000Z" })]));
    expect(host.textContent).toContain("2026-12-03 13:25 UTC");
    expect(host.textContent).not.toContain("分鐘前");
  });

  it("每一輪有「對話輪數」欄，表頭標明", async () => {
    const host = await mount(trace([round({ turns: 7 })]));
    expect(host.querySelector('[data-part="round"] [data-col="turns"]')!.textContent).toBe("7");
    expect(host.querySelector("thead")!.textContent).toContain("對話輪數");
  });
});

describe("TraceCard D3：動作紀錄表", () => {
  it("N 輪就有 N 列，表頭十欄", async () => {
    const host = await mount(trace(Array.from({ length: 12 }, (_, i) => round({ id: `r${i}` }))));
    expect(host.querySelectorAll("table tbody tr[data-part='round']")).toHaveLength(12);
    expect(host.querySelectorAll("thead th")).toHaveLength(10);
    const first = host.querySelector('[data-part="round"] [data-col="index"]')!;
    expect(first.textContent).toContain("1");
  });

  it("偏高在 token 或跑了多久的格子裡，不在結果格", async () => {
    const host = await mount(trace([round({ tokens_high: true, duration_high: true })]));
    const flags = [...host.querySelectorAll('[data-flag="high"]')];
    expect(flags).toHaveLength(2);
    for (const f of flags) {
      expect(f.closest("td")!.matches('[data-col="tokens"], [data-col="duration"]')).toBe(true);
      expect(f.closest("[data-result]")).toBeNull();
    }
    expect(host.querySelector('td[data-col="result"] [data-flag]')).toBeNull();
  });

  it("缺值的格子寫「沒有」", async () => {
    const host = await mount(
      trace([round({ model: null, turns: null, tokens: null, duration_ms: null, cost: null, blocked: null })]),
    );
    for (const c of ["model", "turns", "tokens", "duration", "cost", "blocked"]) {
      expect(host.querySelector(`[data-part="round"] [data-col="${c}"]`)!.textContent).toBe("沒有");
    }
  });

  it("沒有工具呼叫的列，工具呼叫數寫 0；有的寫個數", async () => {
    const host = await mount(trace([round({ id: "a" }), round({ id: "b", tools: [tool(), tool()] })]));
    const counts = [...host.querySelectorAll('[data-part="round"] [data-col="tool-count"]')].map((e) => e.textContent);
    expect(counts).toEqual(["0", "2"]);
  });

  it("點列首的按鈕之後看得到那一輪的工具呼叫", async () => {
    const host = await mount(trace([round({ tools: [tool({ name: "Grep" })] })]));
    await act(async () => toggle(host).click());
    const panel = host.querySelector('[data-part="round-tools"]') as HTMLElement;
    expect(panel.hidden).toBe(false);
    expect(panel.textContent).toContain("Grep");
  });

  it("表外框限高可捲動（樣式在 styles.css）", () => {
    const css = readFileSync(join(import.meta.dirname, "..", "styles.css"), "utf8");
    expect(css).toMatch(/\.trace-table-wrap\s*\{[^}]*max-height[^}]*overflow:\s*auto/);
  });

  it("原始碼沒有寫死色碼", () => {
    const src = readFileSync(join(import.meta.dirname, "TraceCard.tsx"), "utf8");
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(src).not.toMatch(/\brgba?\(/);
  });
});

// 看得見的工具呼叫列：沒掛上，或祖先有 display:none，都算看不見。
const visibleTools = (host: HTMLElement): Element[] =>
  [...host.querySelectorAll('[data-part="tool"]')].filter((e) => {
    for (let n: Element | null = e; n && n !== host; n = n.parentElement) {
      if ((n as HTMLElement).style.display === "none") return false;
    }
    return true;
  });

describe("TraceCard 4.2：工具呼叫清單", () => {
  const withTools = (tools: TraceToolCall[]) => trace([round({ tools })]);

  it("載入時收起：aria-expanded 為 false，清單不可見", async () => {
    const host = await mount(withTools([tool({ name: "Bash" })]));
    const b = toggle(host);
    expect(b.getAttribute("aria-expanded")).toBe("false");
    expect(b.tagName).toBe("BUTTON");
    expect(b.getAttribute("type")).toBe("button");
    expect(b.tabIndex).not.toBe(-1);
    expect(visibleTools(host)).toHaveLength(0);
  });

  it("點一下展開，再點一下收起", async () => {
    const host = await mount(withTools([tool({ name: "Bash" })]));
    const b = toggle(host);
    await act(async () => b.click());
    expect(b.getAttribute("aria-expanded")).toBe("true");
    // 展開動畫的第一格還是 display:none，所以這裡只看有掛上。
    expect(host.querySelectorAll('[data-part="tool"]')).toHaveLength(1);
    expect(host.textContent).toContain("Bash");
    await act(async () => b.click());
    expect(b.getAttribute("aria-expanded")).toBe("false");
    expect(visibleTools(host)).toHaveLength(0);
  });

  it("Enter 與空白鍵：原生按鈕，瀏覽器把它們變成 click", async () => {
    // jsdom 不會把按鍵變成 click。能用鍵盤開關的條件是它是可聚焦的原生 button，
    // 這由上一條斷言；真瀏覽器的實際操作是驗證站的證據。
    const host = await mount(withTools([tool()]));
    const b = toggle(host);
    b.focus();
    expect(document.activeElement).toBe(b);
  });

  it("輸入 <b>x</b> 是字面文字，沒有 <b> 元素", async () => {
    const host = await mount(withTools([tool({ input: "<b>x</b>" })]));
    await act(async () => toggle(host).click());
    expect(host.querySelector("b")).toBeNull();
    const code = host.querySelector("code, pre")!;
    expect(code.textContent).toContain("<b>x</b>");
  });

  it("截斷的輸入後面有「已截斷」，沒截斷的沒有", async () => {
    const host = await mount(
      withTools([tool({ name: "A", input_truncated: true }), tool({ name: "B", input_truncated: false })]),
    );
    await act(async () => toggle(host).click());
    const rows = host.querySelectorAll('[data-part="tool"]');
    expect(rows[0]!.textContent).toContain("…已截斷");
    expect(rows[1]!.textContent).not.toContain("已截斷");
  });

  it("被擋的工具呼叫有圖示與「被擋」", async () => {
    const host = await mount(withTools([tool({ name: "Bash", denied: true })]));
    await act(async () => toggle(host).click());
    const row = host.querySelector('[data-part="tool"]')!;
    expect(row.textContent).toContain("被擋");
    expect(row.querySelector("svg.tabler-icon-ban")).not.toBeNull();
  });

  it("工具呼叫的三種狀態各是不同的圖示加原本的字", async () => {
    const host = await mount(
      withTools([tool({ name: "A", denied: true }), tool({ name: "B", failed: true }), tool({ name: "C" })]),
    );
    await act(async () => toggle(host).click());
    const cols = [...host.querySelectorAll('[data-part="tool"] [data-col="status"]')];
    expect(cols.map((c) => c.querySelector("svg.tabler-icon")?.getAttribute("class")?.split(" ")[1])).toEqual([
      "tabler-icon-ban",
      "tabler-icon-x",
      "tabler-icon-check",
    ]);
    expect(cols.map((c) => c.textContent!.trim())).toEqual(["被擋", "失敗", "完成"]);
  });

  it("展開鈕：收合時是 chevron-right，展開後是 chevron-down，aria-label 不變", async () => {
    const host = await mount(withTools([tool()]));
    const b = toggle(host);
    expect(b.querySelector("svg.tabler-icon-chevron-right")).not.toBeNull();
    expect(b.textContent).not.toMatch(/[▾▸]/);
    await act(async () => b.click());
    expect(b.querySelector("svg.tabler-icon-chevron-down")).not.toBeNull();
    expect(b.querySelector("svg.tabler-icon-chevron-right")).toBeNull();
    expect(b.getAttribute("aria-label")).toBe("第 1 輪，展開看工具呼叫");
  });

  it("零個工具呼叫：展開處是「這一輪沒有工具呼叫」", async () => {
    const host = await mount(withTools([]));
    await act(async () => toggle(host).click());
    expect(host.textContent).toContain("這一輪沒有工具呼叫");
  });

  it("開始時間依舊到新，null 排最後", async () => {
    const host = await mount(
      withTools([
        tool({ name: "N", started_at: null }),
        tool({ name: "Late", started_at: "2026-12-03T13:40:00.000Z" }),
        tool({ name: "Early", started_at: "2026-12-03T13:26:00.000Z" }),
      ]),
    );
    await act(async () => toggle(host).click());
    const names = [...host.querySelectorAll('[data-part="tool"] [data-col="name"]')].map((e) => e.textContent);
    expect(names).toEqual(["Early", "Late", "N"]);
  });

  it("展開與收起前後 fetch 次數為 0", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    const host = await mount(withTools([tool()]));
    expect(f).toHaveBeenCalledTimes(0);
    await act(async () => toggle(host).click());
    await act(async () => toggle(host).click());
    expect(f).toHaveBeenCalledTimes(0);
  });

  it("原始碼沒有 dangerouslySetInnerHTML", () => {
    const src = readFileSync(join(import.meta.dirname, "TraceCard.tsx"), "utf8");
    expect(src).not.toContain("dangerouslySetInnerHTML");
  });
});
