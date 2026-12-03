// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { STATIONS, type Task } from "../../shared/model.ts";
import { TestShell } from "../testing.tsx";
import { LineView } from "./LineView.tsx";
import { StationPanel } from "./StationPanel.tsx";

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
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
});

afterEach(() => {
  document.body.innerHTML = "";
  seen.length = 0;
});

const task = (number: number, visitedUpTo = 3): Task =>
  ({
    number,
    title: `任務 ${number}`,
    state: "open",
    status_labels: [],
    kind_labels: [],
    pulls: [],
    line: {
      stations: STATIONS.map((s, i) => ({
        station: s,
        visited: i <= visitedUpTo,
        current: i === visitedUpTo,
        skill: `fac-${s}`,
        label_events: [],
        comments: [],
        dispatch: null,
        trace: null,
      })),
      edges: [{ from: "入口", to: "分辨", count: 1, required: true }],
      current: STATIONS[visitedUpTo]!,
      previous_state: null,
      anomaly: false,
      anomaly_reasons: [],
      unknown_labels: [],
      waiting: [],
    },
  }) as unknown as Task;

async function mount(tasks: Task[], scheme: "light" | "dark" = "light"): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  await act(async () => {
    createRoot(host).render(
      <TestShell forceColorScheme={scheme}>
        {tasks.map((t) => (
          <LineView key={t.number} task={t} />
        ))}
      </TestShell>,
    );
  });
  return host;
}

const box = (host: ParentNode, n: number, station: string): HTMLElement =>
  host.querySelector<HTMLElement>(`[data-task="${n}"] [data-station="${station}"]`)!;
const panels = (host: ParentNode, n: number): NodeListOf<Element> =>
  host.querySelectorAll(`[data-task="${n}"] .station-panel`);

describe("LineView：唯讀圖（R3.1）", () => {
  it("拖動、連線、平移、縮放全關；滾輪放行給頁面；沒有小地圖與縮放按鈕", async () => {
    const host = await mount([task(1)]);
    const p = seen.at(-1)!;
    expect(p.nodesDraggable).toBe(false);
    expect(p.nodesConnectable).toBe(false);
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
    // 八站八個按鈕，外層有固定高度的容器。
    expect(host.querySelectorAll("[data-station]")).toHaveLength(8);
    expect(host.querySelector(".line-flow")).not.toBeNull();
    // 執行時不插 <style>（CSP）。
    expect(document.querySelectorAll("style")).toHaveLength(0);
  });

  it("每個框都標成不可拖，模擬拖動後位置不變", async () => {
    const host = await mount([task(1)]);
    const nodes = seen.at(-1)!.nodes as { draggable: boolean; position: { x: number; y: number } }[];
    expect(nodes.every((n) => n.draggable === false)).toBe(true);
    const el = box(host, 1, "規格").closest<HTMLElement>(".react-flow__node")!;
    const before = el.style.transform;
    const dispatch = (type: string, x: number): void => {
      el.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: 80 }));
    };
    await act(async () => {
      dispatch("mousedown", 10);
      dispatch("mousemove", 200);
      dispatch("mouseup", 200);
    });
    expect(el.style.transform).toBe(before);
    expect(el.className).not.toContain("draggable");
  });

  it("色彩模式跟 Mantine 的亮暗同步", async () => {
    await mount([task(1)], "dark");
    expect(seen.at(-1)!.forceColorMode).toBe("dark");
    seen.length = 0;
    await mount([task(2)], "light");
    expect(seen.at(-1)!.forceColorMode).toBe("light");
  });
});

describe("LineView：點框展開（R3.8、R3.9）", () => {
  it("框是可聚焦的按鈕，帶 data-station", async () => {
    const host = await mount([task(1)]);
    const b = box(host, 1, "分辨");
    expect(b.tagName).toBe("BUTTON");
    expect(b.getAttribute("type")).toBe("button");
    expect(b.tabIndex).toBeGreaterThanOrEqual(0);
    expect(b.getAttribute("aria-pressed")).toBe("false");
  });

  it("點一下展開，再點收起；展開的內容與 StationPanel 單獨畫出來的一樣", async () => {
    const t = task(1);
    const host = await mount([t]);
    expect(panels(host, 1)).toHaveLength(0);
    await act(async () => box(host, 1, "分辨").click());
    expect(panels(host, 1)).toHaveLength(1);
    expect(box(host, 1, "分辨").getAttribute("aria-pressed")).toBe("true");
    const alone = renderToStaticMarkup(
      <TestShell>
        <StationPanel station={t.line.stations.find((s) => s.station === "分辨")!} pulls={t.pulls} task={t} />
      </TestShell>,
    );
    expect(panels(host, 1)[0]!.textContent).toBe(
      new DOMParser().parseFromString(alone, "text/html").querySelector(".station-panel")!.textContent,
    );
    await act(async () => box(host, 1, "分辨").click());
    expect(panels(host, 1)).toHaveLength(0);
  });

  it("點另一站換成那一站，不會兩個一起開", async () => {
    const host = await mount([task(1)]);
    await act(async () => box(host, 1, "分辨").click());
    await act(async () => box(host, 1, "規格").click());
    expect(panels(host, 1)).toHaveLength(1);
    expect(box(host, 1, "分辨").getAttribute("aria-pressed")).toBe("false");
    expect(box(host, 1, "規格").getAttribute("aria-pressed")).toBe("true");
  });

  it("一頁多筆任務：每筆一張圖，狀態互不影響", async () => {
    const host = await mount([task(1), task(2)]);
    expect(host.querySelectorAll(".react-flow")).toHaveLength(2);
    await act(async () => box(host, 1, "入口").click());
    expect(panels(host, 1)).toHaveLength(1);
    expect(panels(host, 2)).toHaveLength(0);
    expect(box(host, 2, "入口").getAttribute("aria-pressed")).toBe("false");
  });
});
