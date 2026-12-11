// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Relations } from "../../shared/model.ts";
import { Providers } from "../Providers.tsx";
import { SubtaskProvider } from "../relations/SubtaskContext.tsx";
import type { RelationsState } from "../relations/useRelations.ts";
import { cleanupTestRoots, createTestRoot } from "../testRoots.ts";
import { History } from "./History.tsx";
import type { SourceTask } from "./threads.ts";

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
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  expect(cleanupTestRoots()).toBe(0);
  document.body.innerHTML = "";
});

const t = (number: number, title: string, day: number): SourceTask => ({
  number,
  title,
  body: "",
  state: "closed",
  kind_labels: [],
  severity: { level: null, labels: [], conflict: false },
  closed_at: `2026-03-${String(day).padStart(2, "0")}T08:00:00Z`,
});
const rel = (parent: number | null): Relations => ({
  status: "ok",
  parent,
  children: [],
  blocked_by: [],
  blocked_by_unlisted: [],
  blocks: [],
  mentioned_by: [],
});

const TASKS = [t(10, "範例：主任務", 5), t(11, "demo-feat 第 3 塊：做那件事", 4)];
const LOADED: RelationsState = {
  phase: "loaded",
  status: "ok",
  relations: { 10: rel(null), 11: rel(10) },
};

async function mount(relations: RelationsState): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createTestRoot(host);
  await act(async () => {
    root.render(
      <Providers forceColorScheme="light">
        <SubtaskProvider tasks={TASKS} relations={relations}>
          <History tasks={TASKS} relations={relations} />
        </SubtaskProvider>
      </Providers>,
    );
  });
  return host;
}

describe("已完成頁的子任務", () => {
  it("編號後緊接 of #M，標題去掉代號", async () => {
    const host = await mount(LOADED);
    const row = host.querySelector<HTMLElement>("tr.history-child")!;
    expect(row.textContent).toContain("#11");
    expect(row.querySelector("span.of-parent")?.textContent).toBe("of #10");
    expect(row.textContent).toContain("做那件事");
    expect(row.textContent).not.toContain("demo-feat");
  });

  it("搜尋「第 3 塊」仍命中那一列", async () => {
    const host = await mount(LOADED);
    const input = host.querySelector<HTMLInputElement>('input[type="search"]')!;
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      set.call(input, "第 3 塊");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(host.querySelector("tr.history-child")?.textContent).toContain("#11");
  });

  it("關係讀不到：照原標題", async () => {
    const host = await mount({ phase: "failed" } as RelationsState);
    expect(host.querySelector(".of-parent")).toBeNull();
    expect(host.textContent).toContain("demo-feat 第 3 塊：做那件事");
  });
});
