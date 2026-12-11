// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanupTestRoots, createTestRoot } from "../testRoots.ts";
import type { Relations, Task } from "../../shared/model.ts";
import { TestShell } from "../testing.tsx";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { BlockedGraph, FLOW_HEIGHT } from "./BlockedGraph.tsx";
import { graph } from "./graph.ts";
import type { RelationView } from "./useRelations.ts";

// 記下每一次交給 React Flow 的屬性，其餘照真的跑。
const seen: Record<string, unknown>[] = [];
vi.mock("@xyflow/react", async (orig) => {
  const real = await orig<typeof import("@xyflow/react")>();
  return {
    ...real,
    ReactFlow: (props: Record<string, unknown>) => {
      seen.push(props);
      return <real.ReactFlow {...(props as object)} />;
    },
  };
});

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
  // jsdom 沒有版面，在測試裡補假的量測。產品程式碼不動。
  globalThis.ResizeObserver = class {
    constructor(private readonly cb: ResizeObserverCallback) {}
    observe(target: Element): void {
      queueMicrotask(() => this.cb([{ target } as ResizeObserverEntry], this as unknown as ResizeObserver));
    }
    unobserve(): void {}
    disconnect(): void {}
  };
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", { configurable: true, get: () => 160 });
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get: () => 64 });
  (window as unknown as { DOMMatrixReadOnly: unknown }).DOMMatrixReadOnly = class {
    m22 = 1;
  };
  Element.prototype.getBoundingClientRect = () => new DOMRect(0, 0, 160, 64);
});

afterEach(() => {
  expect(cleanupTestRoots(), "測試結束時還有沒清掉的計時器").toBe(0);
  document.body.innerHTML = "";
  seen.length = 0;
});

const line = { stations: [], edges: [], current: null, previous_state: null, anomaly: false, anomaly_reasons: [], unknown_labels: [], waiting: [] };
const task = (number: number, state: "open" | "closed" = "open"): Task =>
  ({ number, title: `範例：${number}`, body: "", state, status_labels: [], kind_labels: [], line, label_events: [], pulls: [] }) as unknown as Task;
const rel = (o: Partial<Relations>): RelationView => ({ status: "ok", parent: null, children: [], blocked_by: [], blocked_by_unlisted: [], blocks: [], mentioned_by: [], ...o });

const tasks = [task(4, "closed"), task(6), task(9)];
const relations: Record<number, RelationView> = { 4: rel({}), 6: rel({ blocked_by: [4, 9] }), 9: rel({}) };

async function mount(t: Task[], r: Record<number, RelationView>, scheme: "light" | "dark" = "light"): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  await act(async () => {
    createTestRoot(host).render(
      <TestShell forceColorScheme={scheme}>
        <BlockedGraph tasks={t} relations={r} />
      </TestShell>,
    );
  });
  return host;
}

describe("BlockedGraph", () => {
  it("沒有任何先後關係：整個「先後」區不出現", async () => {
    const host = await mount([task(1), task(2)], { 1: rel({}), 2: rel({}) });
    expect(host.querySelector(".blocked-section")).toBeNull();
    expect(host.textContent).not.toContain("先後");
    expect(seen).toHaveLength(0);
  });

  it("有先後關係：有「先後」區，框與箭頭畫出來", async () => {
    const host = await mount(tasks, relations);
    expect(host.querySelector(".blocked-section")!.textContent).toContain("先後");
    expect(host.querySelectorAll("[data-blocked-box]")).toHaveLength(3);
    expect(host.querySelector('.blocked-edge[data-from="4"][data-to="6"]')).not.toBeNull();
    expect(host.querySelector('[data-blocked-box="4"]')!.textContent).toContain("已關掉");
    expect(host.querySelector('[data-blocked-box="6"]')!.textContent).toContain("等待中");
    expect(host.querySelector('[data-blocked-box="9"]')!.textContent).not.toContain("等待中");
  });

  it("拖動、連線、平移、縮放全關；沒有小地圖、縮放按鈕、動畫箭頭", async () => {
    const host = await mount(tasks, relations);
    const p = seen.at(-1)!;
    expect(p.nodesDraggable).toBe(false);
    expect(p.nodesConnectable).toBe(false);
    expect(p.edgesReconnectable).toBe(false);
    expect(p.elementsSelectable).toBe(false);
    expect(p.panOnDrag).toBe(false);
    expect(p.panOnScroll).toBe(false);
    expect(p.zoomOnScroll).toBe(false);
    expect(p.zoomOnPinch).toBe(false);
    expect(p.zoomOnDoubleClick).toBe(false);
    expect(p.preventScrolling).toBe(false);
    expect((p.edges as { animated?: boolean }[]).some((e) => e.animated)).toBe(false);
    expect(host.querySelector(".react-flow__minimap")).toBeNull();
    expect(host.querySelector(".react-flow__controls")).toBeNull();
    expect(document.querySelectorAll("style")).toHaveLength(0);
  });

  it("每個框都標成不可拖，模擬拖動後位置不變", async () => {
    const host = await mount(tasks, relations);
    const nodes = seen.at(-1)!.nodes as { draggable: boolean }[];
    expect(nodes.every((n) => n.draggable === false)).toBe(true);
    const el = host.querySelector<HTMLElement>('[data-blocked-box="6"]')!.closest<HTMLElement>(".react-flow__node")!;
    const before = el.style.transform;
    await act(async () => {
      for (const [type, x] of [["mousedown", 10], ["mousemove", 200], ["mouseup", 200]] as const) {
        el.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: 80 }));
      }
    });
    expect(el.style.transform).toBe(before);
  });

  it("框是連結：跳到 #task-<編號>，可聚焦，不是按鈕", async () => {
    const host = await mount(tasks, relations);
    const a = host.querySelector<HTMLAnchorElement>('[data-blocked-box="6"] a')!;
    expect(a.tagName).toBe("A");
    expect(a.getAttribute("href")).toBe("#task-6");
    expect(a.tabIndex).toBeGreaterThanOrEqual(0);
    expect(host.querySelector(".blocked-section button:not(.help-button)")).toBeNull();
    await act(async () => a.click());
    expect(window.location.hash).toBe("#task-6");
  });

  it("色彩模式跟 Mantine 的亮暗同步", async () => {
    await mount(tasks, relations, "dark");
    expect(seen.at(-1)!.forceColorMode).toBe("dark");
    seen.length = 0;
    await mount(tasks, relations, "light");
    expect(seen.at(-1)!.forceColorMode).toBe("light");
  });

  it("外層是可捲動的容器；放得下時內層高度是 FLOW_HEIGHT，不縮放", async () => {
    const host = await mount(tasks, relations);
    expect(host.querySelector(".blocked-flow")).not.toBeNull();
    expect(host.querySelector(".blocked-overflow")).toBeNull();
    const p = seen.at(-1)!;
    expect(p.height).toBe(FLOW_HEIGHT);
    expect(p.fitView).toBeUndefined();
    const canvas = host.querySelector<HTMLElement>(".blocked-flow > .blocked-canvas")!;
    expect(canvas.style.height).toBe(`${FLOW_HEIGHT}px`);
    expect(canvas.style.width).toBe(`${graph(tasks, relations).width}px`);
    expect(canvas.querySelector(".react-flow")).not.toBeNull();
  });

  it("畫布容器的行內寬高等於 g.width 與 max(FLOW_HEIGHT, g.height)，每個框都在裡面", async () => {
    const many = Array.from({ length: 9 }, (_, i) => task(i + 1));
    const r: Record<number, RelationView> = {};
    for (const t of many) r[t.number] = rel({ blocked_by: t.number === 1 ? [] : [1] });
    const host = await mount(many, r);
    const g = graph(many, r);
    const canvas = host.querySelector<HTMLElement>(".blocked-flow > .blocked-canvas")!;
    expect(canvas.style.width).toBe(`${g.width}px`);
    expect(canvas.style.height).toBe(`${Math.max(FLOW_HEIGHT, g.height)}px`);
    expect(host.textContent).not.toContain("放不下");
    for (const b of g.boxes) {
      expect(canvas.querySelector(`[data-blocked-box="${b.number}"]`)).not.toBeNull();
    }
  });

  it("框太多：不出現「放不下」，內層高度跟著圖長，不加縮放", async () => {
    const many = Array.from({ length: 12 }, (_, i) => task(i + 1));
    const r: Record<number, RelationView> = {};
    for (const t of many) r[t.number] = rel({ blocked_by: t.number === 1 ? [] : [1] });
    const host = await mount(many, r);
    expect(host.querySelector(".blocked-overflow")).toBeNull();
    expect(host.textContent).not.toContain("放不下");
    const g = graph(many, r);
    expect(g.height).toBeGreaterThan(FLOW_HEIGHT);
    const p = seen.at(-1)!;
    expect(p.height).toBe(g.height);
    expect(p.width).toBe(g.width);
    expect(p.fitView).toBeUndefined();
    expect(p.zoomOnScroll).toBe(false);
    expect(host.querySelectorAll("[data-blocked-box]")).toHaveLength(12);
  });

  it("外框 .blocked-flow 在樣式裡是 overflow: auto", () => {
    const css = readFileSync(resolve(import.meta.dirname, "..", "styles.css"), "utf8");
    expect(css).toMatch(/\.blocked-flow\s*\{[^}]*overflow:\s*auto/);
  });
});
