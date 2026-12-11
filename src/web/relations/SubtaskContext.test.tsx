// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { createRoot } from "react-dom/client";
import { act, type ReactNode } from "react";
import { describe, expect, it } from "vitest";
import type { Relations } from "../../shared/model.ts";
import { OfParent, SubtaskProvider, useSubtask, useSubtaskContext, type SubtaskContextValue } from "./SubtaskContext.tsx";
import type { RelationsState } from "./useRelations.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const rel = (parent: number | null): Relations => ({
  status: "ok",
  parent,
  children: [],
  blocked_by: [],
  blocked_by_unlisted: [],
  blocks: [],
  mentioned_by: [],
});

function Probe({ task }: { task: { number: number; title: string } }): ReactNode {
  const v = useSubtask(task);
  return <p data-of={v.of === null ? "" : String(v.of.number)}>{v.shown}</p>;
}

describe("useSubtask", () => {
  it("沒有 provider：原標題、of 是 null，不丟錯", () => {
    const out = renderToStaticMarkup(<Probe task={{ number: 2, title: "foo 第 1 塊：x" }} />);
    expect(out).toContain("foo 第 1 塊：x");
    expect(out).toContain('data-of=""');
  });
  it("有 provider：去代號並帶 of", () => {
    const tasks = [
      { number: 1, title: "主" },
      { number: 2, title: "foo 第 1 塊：x" },
    ];
    const relations: RelationsState = { phase: "loaded", status: "ok", relations: { 2: rel(1) } };
    const out = renderToStaticMarkup(
      <SubtaskProvider tasks={tasks} relations={relations}>
        <Probe task={tasks[1]!} />
      </SubtaskProvider>,
    );
    expect(out).toContain(">x<");
    expect(out).toContain('data-of="1"');
  });
});

describe("OfParent", () => {
  const of = { number: 7, title: "主任務" };
  it("link=false 是 span.of-parent，有字 of #N", () => {
    const out = renderToStaticMarkup(<OfParent of={of} link={false} />);
    expect(out).toBe('<span class="of-parent">of #7</span>');
  });
  it("link 是連到 #/task/N 的 a", () => {
    const out = renderToStaticMarkup(<OfParent of={of} link />);
    expect(out).toContain('<a class="of-parent" href="#/task/7"');
    expect(out).toContain("of #7");
  });
  it("showTitle 帶主任務標題；標題是 null 只寫 of #N", () => {
    expect(renderToStaticMarkup(<OfParent of={of} link showTitle />)).toContain("of #7 主任務");
    expect(renderToStaticMarkup(<OfParent of={{ number: 7, title: null }} link showTitle />)).toContain(">of #7<");
  });
});

describe("SubtaskProvider 的 Map", () => {
  const tasks = Array.from({ length: 200 }, (_, i) => ({ number: i + 2, title: `foo 第 ${i} 塊：x` }));
  const all = [{ number: 1, title: "主" }, ...tasks];
  const relations: RelationsState = {
    phase: "loaded",
    status: "ok",
    relations: Object.fromEntries(tasks.map((t) => [t.number, rel(1)])),
  };

  it("清單與關係沒換就不重建；200 張卡重畫 10 次 tasks.find 為 0", async () => {
    const seen: SubtaskContextValue[] = [];
    function Spy(): ReactNode {
      seen.push(useSubtaskContext());
      return null;
    }
    function Cards(): ReactNode {
      return <>{tasks.map((t) => <Probe key={t.number} task={t} />)}</>;
    }
    const tree = (
      <SubtaskProvider tasks={all} relations={relations}>
        <Spy />
        <Cards />
      </SubtaskProvider>
    );
    const el = document.createElement("div");
    const root = createRoot(el);
    const realFind = Array.prototype.find;
    let finds = 0;
    Array.prototype.find = function (this: unknown[], ...args: Parameters<typeof realFind>) {
      finds++;
      return realFind.apply(this, args);
    } as typeof realFind;
    try {
      for (let i = 0; i < 10; i++) {
        await act(async () => {
          root.render(tree);
        });
        // 同一份 props 重畫：用新的元素觸發
        await act(async () => {
          root.render(
            <SubtaskProvider tasks={all} relations={relations}>
              <Spy />
              <Cards />
            </SubtaskProvider>,
          );
        });
      }
    } finally {
      Array.prototype.find = realFind;
    }
    expect(finds).toBe(0);
    expect(new Set(seen.map((s) => s.index)).size).toBe(1);
    expect(el.querySelectorAll("p").length).toBe(200);
    root.unmount();
  });

  it("tasks 換了就重建", async () => {
    const seen: SubtaskContextValue[] = [];
    function Spy(): ReactNode {
      seen.push(useSubtaskContext());
      return null;
    }
    const root = createRoot(document.createElement("div"));
    await act(async () => root.render(<SubtaskProvider tasks={all} relations={relations}><Spy /></SubtaskProvider>));
    await act(async () => root.render(<SubtaskProvider tasks={[...all]} relations={relations}><Spy /></SubtaskProvider>));
    expect(new Set(seen.map((s) => s.index)).size).toBe(2);
    root.unmount();
  });
});
