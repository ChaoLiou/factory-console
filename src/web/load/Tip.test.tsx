// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { GlossaryEntry, GlossaryResponse } from "../../shared/model.ts";
import { Providers } from "../Providers.tsx";
import { cleanupTestRoots, createTestRoot } from "../testRoots.ts";
import { Tip, TIP_GRACE_MS, TIP_MS, type TipClock } from "./Tip.tsx";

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

let glossary: GlossaryResponse | "down" = "down";
const fetched: string[] = [];

beforeEach(() => {
  fetched.length = 0;
  vi.stubGlobal("fetch", async (url: string) => {
    fetched.push(url);
    if (url === "/api/glossary" && glossary !== "down") return new Response(JSON.stringify(glossary));
    return new Response("nope", { status: 500 });
  });
});

afterEach(() => {
  expect(cleanupTestRoots(), "測試結束時還有沒清掉的計時器").toBe(0);
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  glossary = "down";
});

// 手動走的假時鐘：只有 advance 會讓時間前進，到期的依序觸發。
function makeClock(): { clock: TipClock; advance: (ms: number) => Promise<void>; pending: () => number } {
  let t = 0;
  let next = 0;
  const q = new Map<number, { at: number; fn: () => void }>();
  const clock: TipClock = {
    setTimeout: (fn, ms) => {
      q.set(++next, { at: t + ms, fn });
      return next;
    },
    clearTimeout: (h) => {
      q.delete(h as number);
    },
  };
  const advance = async (ms: number): Promise<void> => {
    const target = t + ms;
    for (;;) {
      let hit: [number, { at: number; fn: () => void }] | null = null;
      for (const e of q) if (e[1].at <= target && (hit === null || e[1].at < hit[1].at)) hit = e;
      if (!hit) break;
      q.delete(hit[0]);
      t = hit[1].at;
      await act(async () => {
        hit![1].fn();
      });
    }
    t = target;
  };
  return { clock, advance, pending: () => q.size };
}

const entry = (term: string, definition = `${term}的定義`): GlossaryEntry => ({ term, definition, source: "CONTEXT.md" });
const okGlossary = (...terms: string[]): GlossaryResponse => ({ status: "ok", missing: [], entries: terms.map((t) => entry(t)) });

async function show(clock: TipClock): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createTestRoot(host);
  await act(async () => {
    root.render(
      <Providers forceColorScheme="light">
        <Tip clock={clock} />
      </Providers>,
    );
  });
  return host;
}

const term = (host: HTMLElement): string | undefined => host.querySelector(".tip b")?.textContent ?? undefined;
const card = (host: HTMLElement): HTMLElement => host.querySelector<HTMLElement>(".tip")!;
const pz = (host: HTMLElement): HTMLButtonElement => host.querySelector<HTMLButtonElement>(".tip button")!;
const act1 = (fn: () => void): Promise<void> => act(async () => fn());
const hoverOn = (host: HTMLElement): Promise<void> =>
  act1(() => card(host).dispatchEvent(new MouseEvent("mouseover", { bubbles: true, relatedTarget: null })));
const hoverOff = (host: HTMLElement): Promise<void> =>
  act1(() => card(host).dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body })));
const click = (el: HTMLElement): Promise<void> => act1(() => el.dispatchEvent(new MouseEvent("click", { bubbles: true })));

describe("Tip 的節奏", () => {
  it("常數：六秒一則、放開等一秒", () => {
    expect(TIP_MS).toBe(6000);
    expect(TIP_GRACE_MS).toBe(1000);
  });

  it("一，不碰它，滿六秒換下一則", async () => {
    glossary = okGlossary("甲", "乙", "丙");
    const { clock, advance } = makeClock();
    const host = await show(clock);
    expect(term(host)).toBe("甲");
    await advance(5999);
    expect(term(host)).toBe("甲");
    await advance(1);
    expect(term(host)).toBe("乙");
    await advance(TIP_MS);
    expect(term(host)).toBe("丙");
  });

  it("二，游標移到卡片上，過十秒仍是同一則", async () => {
    glossary = okGlossary("甲", "乙");
    const { clock, advance } = makeClock();
    const host = await show(clock);
    await hoverOn(host);
    await advance(10000);
    expect(term(host)).toBe("甲");
  });

  it("三，鍵盤聚焦在卡片上，過十秒仍是同一則", async () => {
    glossary = okGlossary("甲", "乙");
    const { clock, advance } = makeClock();
    const host = await show(clock);
    await act1(() => card(host).focus());
    await advance(10000);
    expect(term(host)).toBe("甲");
  });

  it("三之二，鍵盤聚焦在暫停鍵上，過十秒仍是同一則；移開焦點之後才繼續", async () => {
    glossary = okGlossary("甲", "乙");
    const { clock, advance } = makeClock();
    const host = await show(clock);
    await act1(() => pz(host).focus());
    await advance(10000);
    expect(term(host)).toBe("甲");
    await act1(() => pz(host).blur());
    await advance(TIP_GRACE_MS);
    expect(term(host)).toBe("乙");
  });

  it("四，按暫停鍵，過十秒仍是同一則；再按一次放開", async () => {
    glossary = okGlossary("甲", "乙");
    const { clock, advance } = makeClock();
    const host = await show(clock);
    await click(pz(host));
    await advance(10000);
    expect(term(host)).toBe("甲");
    await click(pz(host));
    await advance(TIP_GRACE_MS - 1);
    expect(term(host)).toBe("甲");
    await advance(1);
    expect(term(host)).toBe("乙");
  });

  it("五，游標移開：999 毫秒仍同一則，滿 1000 換，再過 5999 仍是這一則，滿 6000 才換", async () => {
    glossary = okGlossary("甲", "乙", "丙");
    const { clock, advance } = makeClock();
    const host = await show(clock);
    await advance(3000);
    await hoverOn(host);
    await advance(20000);
    await hoverOff(host);
    await advance(999);
    expect(term(host)).toBe("甲");
    await advance(1);
    expect(term(host)).toBe("乙");
    await advance(5999);
    expect(term(host)).toBe("乙");
    await advance(1);
    expect(term(host)).toBe("丙");
  });

  it("六，游標與暫停鍵同時成立：只放開游標不換；兩個都放開才開始等一秒", async () => {
    glossary = okGlossary("甲", "乙");
    const { clock, advance } = makeClock();
    const host = await show(clock);
    await hoverOn(host);
    await click(pz(host));
    await hoverOff(host);
    await advance(10000);
    expect(term(host)).toBe("甲");
    await click(pz(host));
    await advance(999);
    expect(term(host)).toBe("甲");
    await advance(1);
    expect(term(host)).toBe("乙");
  });

  it("七，等的那一秒內游標又移上來：不換", async () => {
    glossary = okGlossary("甲", "乙");
    const { clock, advance } = makeClock();
    const host = await show(clock);
    await hoverOn(host);
    await hoverOff(host);
    await advance(500);
    await hoverOn(host);
    await advance(10000);
    expect(term(host)).toBe("甲");
    expect(card(host).className).toContain("held");
  });

  it("八，只有一則名詞：不換也不報錯，沒有留下計時器", async () => {
    glossary = okGlossary("甲");
    const { clock, advance, pending } = makeClock();
    const host = await show(clock);
    await hoverOn(host);
    await hoverOff(host);
    await advance(30000);
    expect(term(host)).toBe("甲");
    expect(pending()).toBe(0);
  });

  it("九，unreadable 或沒有條目：找不到那張卡", async () => {
    glossary = { status: "unreadable", reason: "讀不到" };
    const a = makeClock();
    const host = await show(a.clock);
    expect(host.querySelector(".tip")).toBeNull();
    await a.advance(10000);
    expect(host.querySelector(".tip")).toBeNull();

    glossary = { status: "ok", missing: [], entries: [{ term: "x", definition: "y", source: "CLAUDE.md" }] };
    const b = makeClock();
    const host2 = await show(b.clock);
    expect(host2.querySelector(".tip")).toBeNull();
  });

  it("第幾則的小圓點由索引與總數算", async () => {
    glossary = okGlossary("甲", "乙", "丙");
    const { clock, advance } = makeClock();
    const host = await show(clock);
    const dots = (): string[] => [...host.querySelectorAll(".tip .dots i")].map((i) => i.className);
    expect(dots()).toEqual(["on", "", ""]);
    await advance(TIP_MS);
    expect(dots()).toEqual(["", "on", ""]);
    await advance(TIP_MS * 2);
    expect(dots()).toEqual(["on", "", ""]);
  });
});

describe("暫停鍵與視覺提示", () => {
  it("一，暫停鍵有 aria-label，內容只有圖示、沒有說明文字", async () => {
    glossary = okGlossary("甲", "乙");
    const host = await show(makeClock().clock);
    const b = pz(host);
    expect(b.getAttribute("type")).toBe("button");
    expect(b.getAttribute("aria-label")).toBe("暫停名詞提示");
    expect(b.querySelector("svg.tabler-icon-player-pause")).not.toBeNull();
    expect(b.textContent).toBe("");
  });

  it("二，按下去 aria-pressed 變 true、卡片有停住的 class、圖示變播放；再按變回來", async () => {
    glossary = okGlossary("甲", "乙");
    const host = await show(makeClock().clock);
    expect(pz(host).getAttribute("aria-pressed")).toBe("false");
    expect(card(host).className).not.toContain("held");
    await click(pz(host));
    expect(pz(host).getAttribute("aria-pressed")).toBe("true");
    expect(card(host).className).toContain("held");
    expect(pz(host).querySelector("svg.tabler-icon-player-play")).not.toBeNull();
    expect(pz(host).getAttribute("aria-label")).toBe("暫停名詞提示");
    await click(pz(host));
    expect(pz(host).getAttribute("aria-pressed")).toBe("false");
    expect(card(host).className).not.toContain("held");
    expect(pz(host).querySelector("svg.tabler-icon-player-pause")).not.toBeNull();
    expect(pz(host).getAttribute("aria-label")).toBe("暫停名詞提示");
  });

  it("游標停住時外框與圖示也變，但 aria-pressed 不變", async () => {
    glossary = okGlossary("甲", "乙");
    const host = await show(makeClock().clock);
    await hoverOn(host);
    expect(card(host).className).toContain("held");
    expect(pz(host).querySelector("svg.tabler-icon-player-play")).not.toBeNull();
    expect(pz(host).getAttribute("aria-pressed")).toBe("false");
  });

  it("三，按暫停鍵沒有呼叫 fetch（除了讀名詞那一次）", async () => {
    glossary = okGlossary("甲", "乙");
    const host = await show(makeClock().clock);
    const before = fetched.length;
    await click(pz(host));
    await click(pz(host));
    expect(fetched.length).toBe(before);
  });

  it("四，卡片文字找不到「暫停」「停止」「移過去」", async () => {
    glossary = okGlossary("甲", "乙");
    const host = await show(makeClock().clock);
    for (const held of [false, true]) {
      if (held) await hoverOn(host);
      const text = card(host).textContent ?? "";
      for (const w of ["暫停", "停止", "移過去"]) expect(text).not.toContain(w);
    }
  });
});
