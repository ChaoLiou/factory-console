// @vitest-environment jsdom
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { act } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Task } from "../../shared/model.ts";
import { CELLS, MAP_HEIGHT, MAP_WIDTH } from "../map/layout.ts";
import { PipelineMap } from "../map/PipelineMap.tsx";
import { Providers } from "../Providers.tsx";
import { cleanupTestRoots, createTestRoot } from "../testRoots.ts";
import { scaleFor } from "./ScaledMap.tsx";

const ROOT = resolve(import.meta.dirname, "..", "..", "..");

// 假的 ResizeObserver：記下每一個被量的元素，測試自己決定它多寬。
let observed: { el: Element; cb: ResizeObserverCallback }[] = [];
class FakeRO {
  constructor(private cb: ResizeObserverCallback) {}
  observe(el: Element): void {
    observed.push({ el, cb: this.cb });
  }
  unobserve(): void {}
  disconnect(): void {
    observed = observed.filter((o) => o.cb !== this.cb);
  }
}

let leftWidth = 1270;
let layerTop = 230;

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

beforeEach(() => {
  observed = [];
  vi.stubGlobal("ResizeObserver", FakeRO);
  Object.defineProperty(window, "innerHeight", { value: 1080, configurable: true });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const isLayer = this.classList.contains("map-scroll");
    return {
      x: 0,
      y: isLayer ? layerTop : 0,
      top: isLayer ? layerTop : 0,
      left: 0,
      right: leftWidth,
      bottom: 0,
      width: leftWidth,
      height: 0,
      toJSON: () => ({}),
    } as DOMRect;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  expect(cleanupTestRoots(), "測試結束時還有沒清掉的計時器").toBe(0);
  document.body.innerHTML = "";
  document.head.innerHTML = "";
});

const tasks: Task[] = [];

function mount(): HTMLElement {
  const host = document.createElement("div");
  document.body.appendChild(host);
  act(() => {
    createTestRoot(host).render(
      <Providers>
        <PipelineMap tasks={tasks} now="2026-01-10T12:00:00Z" onPick={() => {}} />
      </Providers>,
    );
  });
  return host;
}

function resize(width: number): void {
  leftWidth = width;
  act(() => {
    for (const o of observed) o.cb([], {} as ResizeObserver);
  });
}

function outer(host: HTMLElement): HTMLElement {
  return host.querySelector<HTMLElement>(".map-scaled")!;
}

// CSSOM 會把數字四捨五入，所以讀回來用數字比，不比字串。
function kOf(o: HTMLElement): number {
  const m = /^scale\(([\d.]+)\)$/.exec((o.firstElementChild as HTMLElement).style.transform);
  return m === null ? NaN : parseFloat(m[1]!);
}

describe("ScaledMap 的比例", () => {
  it("scaleFor：左欄 1270、視窗高 1080、頂端 230 時 k 在 0.8 到 0.9", () => {
    const k = scaleFor(1270, 1080, 230);
    expect(k).toBeGreaterThanOrEqual(0.8);
    expect(k).toBeLessThanOrEqual(0.9);
  });

  it("scaleFor：左欄 500 時 k 是 0.6；左欄 2000 時 k 是 1", () => {
    expect(scaleFor(500, 1080, 230)).toBe(0.6);
    expect(scaleFor(2000, 1400, 100)).toBe(1);
  });

  it("scaleFor：可用高 = 視窗高 − 頂端 − 16", () => {
    // 可用高 = 970 + 16 剛好是 k = 1 的高
    expect(scaleFor(5000, 970 + 100 + 16, 100)).toBe(1);
    expect(scaleFor(5000, 970 + 100 + 16 - 97, 100)).toBeCloseTo(0.9, 5);
  });
});

describe("ScaledMap 畫面", () => {
  it("外層是 1400k × 970k，裡層 transform: scale(k)、origin 左上", () => {
    const host = mount();
    const k = scaleFor(1270, 1080, 230);
    const o = outer(host);
    expect(parseFloat(o.style.width)).toBeCloseTo(MAP_WIDTH * k, 1);
    expect(parseFloat(o.style.height)).toBeCloseTo(MAP_HEIGHT * k, 1);
    const inner = o.firstElementChild as HTMLElement;
    expect(kOf(outer(host))).toBeCloseTo(k, 4);
    expect(inner.style.transformOrigin).toMatch(/^(top left|left top)$/);
  });

  it("左欄 500：k 是 0.6，外層 504 × 582，被 .map-scroll 包著（可橫向捲動）", () => {
    leftWidth = 500;
    const host = mount();
    const o = outer(host);
    expect(kOf(o)).toBe(0.6);
    expect(parseFloat(o.style.width)).toBeCloseTo(MAP_WIDTH * 0.6, 1);
    expect(o.parentElement!.classList.contains("map-scroll")).toBe(true);
    const css = readFileSync(join(ROOT, "src/web/styles.css"), "utf8");
    expect(css).toMatch(/\.map-scroll\s*\{[^}]*overflow-x:\s*auto/);
  });

  it("左欄 2000：k 是 1", () => {
    leftWidth = 2000;
    layerTop = 50; // 可用高 1014 > 970，寬高都夠，不受高度限制
    const host = mount();
    expect(kOf(outer(host))).toBe(1);
  });

  it("左欄寬度變了，ResizeObserver 回呼之後比例跟著變", () => {
    const host = mount();
    resize(800);
    const k = scaleFor(800, 1080, 230);
    expect(kOf(outer(host))).toBeCloseTo(k, 4);
  });

  it("每一框內嵌的 left、top、width、height 與 layout.ts 逐一相同，順序也不變", () => {
    const host = mount();
    const canvas = host.querySelector<HTMLElement>(".map-canvas")!;
    expect(canvas.style.width).toBe(`${MAP_WIDTH}px`);
    expect(canvas.style.height).toBe(`${MAP_HEIGHT}px`);
    const boxes = [...canvas.querySelectorAll<HTMLElement>("[data-box]")];
    expect(boxes.map((b) => b.dataset.box)).toEqual(CELLS.map((c) => c.box));
    boxes.forEach((b, i) => {
      const c = CELLS[i]!;
      expect([b.style.left, b.style.top, b.style.width, b.style.height]).toEqual([`${c.x}px`, `${c.y}px`, `${c.w}px`, `${c.h}px`]);
    });
  });
});

describe("沒有新的 inline 樣式標籤、CSP 不動", () => {
  it("ScaledMap.tsx 不插 <style>", () => {
    const src = readFileSync(join(ROOT, "src/web/standing/ScaledMap.tsx"), "utf8");
    expect(src).not.toMatch(/<style|createElement\(\s*["']style|insertRule|adoptedStyleSheets/);
  });

  it("畫出來的 DOM 沒有 <style>", () => {
    const host = mount();
    expect(host.querySelector("style")).toBeNull();
  });

  it("dist/ 有的話，index.html 沒有內嵌 <style>", () => {
    const dist = join(ROOT, "dist/web/index.html");
    if (!existsSync(dist)) return;
    expect(readFileSync(dist, "utf8")).not.toMatch(/<style/i);
  });

  it("server 的 CSP 仍是 default-src 'self'", () => {
    const hits = ["src/server/app.ts", "src/server/guard.ts"].filter((f) => existsSync(join(ROOT, f))).map((f) => readFileSync(join(ROOT, f), "utf8"));
    expect(hits.join("\n")).toMatch(/default-src 'self'/);
  });
});

describe("右欄高度與捲動（5.2）", () => {
  // jsdom 沒有版面，量不到 scrollHeight；這裡驗規則與結構，真實的捲動留給驗證站錄影。
  const css = readFileSync(join(ROOT, "src/web/styles.css"), "utf8");

  it("右欄容器 position: relative、不貢獻高度；裡面一層 absolute、inset: 0、overflow-y: auto", () => {
    expect(css).toMatch(/\.waiting-col\s*\{[^}]*position:\s*relative/);
    expect(css).toMatch(/\.waiting-scroll\s*\{[^}]*position:\s*absolute[^}]*inset:\s*0[^}]*overflow-y:\s*auto/);
  });

  it("窄視窗單欄：右欄有自己的最大高度，仍自己捲動", () => {
    expect(css).toMatch(/@media[^{]*max-width[^{]*\{[^@]*\.waiting-col\s*\{[^}]*max-height/);
  });

  it("WaitingList 的卡片都在 .waiting-scroll 裡，.waiting-col 本身沒有直接的卡片", async () => {
    const { WaitingList } = await import("./WaitingList.tsx");
    const many: Task[] = Array.from({ length: 30 }, (_, i) => ({
      number: 100 + i,
      title: `任務 ${i}`,
      body: "",
      state: "open",
      status_labels: [],
      kind_labels: [],
      line: { waiting: [] },
      label_events: [],
      place: { box: "審查關卡", state: "waiting", since: "2026-01-10T11:00:00Z" },
      pulls: [],
      severity: { level: null, labels: [], conflict: false },
    })) as unknown as Task[];
    const host = document.createElement("div");
    document.body.appendChild(host);
    act(() => {
      createTestRoot(host).render(
        <Providers>
          <WaitingList tasks={many} now="2026-01-10T12:00:00Z" />
        </Providers>,
      );
    });
    const col = host.querySelector(".waiting-col")!;
    const scroll = col.querySelector(".waiting-scroll")!;
    expect(scroll.querySelectorAll("[data-card]").length).toBe(30);
    expect([...col.children].filter((c) => c.hasAttribute("data-card")).length).toBe(0);
  });
});
