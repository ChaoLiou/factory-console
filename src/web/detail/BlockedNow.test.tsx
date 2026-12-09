import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Box, Relations, Task } from "../../shared/model.ts";
import type { RelationsState } from "../relations/useRelations.ts";
import { TestShell } from "../testing.tsx";
import { BlockedNow } from "./BlockedNow.tsx";
import { Now } from "./Now.tsx";

type Stopped = NonNullable<Task["place"]>["stopped_from"];

function task(n: number, over: Partial<Task> & { box?: Box; ps?: "queued" | "waiting" | "running"; stopped_from?: Stopped } = {}): Task {
  const { box = "實作", ps = "queued", stopped_from = null, ...rest } = over;
  return {
    number: n,
    title: `任務 ${n}`,
    body: "",
    state: "open",
    status_labels: [],
    kind_labels: [],
    place: { box, state: ps, since: null, blocker_station: box === "實作", stopped_from },
    pulls: [],
    severity: { level: null, labels: [], conflict: false },
    line: { anomaly: false, anomaly_reasons: [], previous_state: null, steps: [], unknown_labels: [] },
    ...rest,
  } as unknown as Task;
}

const rel = (over: Partial<Relations> = {}): Relations => ({
  status: "ok",
  parent: null,
  children: [],
  blocked_by: [],
  blocked_by_unlisted: [],
  blocks: [],
  mentioned_by: [],
  ...over,
});
const loaded = (relations: Record<number, Relations>): RelationsState => ({ phase: "loaded", status: "ok", relations });

const html = (t: Task, all: Task[], relations: RelationsState | undefined): string =>
  renderToStaticMarkup(
    <TestShell>
      <BlockedNow task={t} tasks={all} relations={relations} />
    </TestShell>,
  );

describe("詳細頁「目前」段：在等誰與來源", () => {
  const blocker = task(10, { box: "實作", ps: "running" });

  it("自己擋：每個編號連到 #/task/N，並附所在站", () => {
    const me = task(1);
    const out = html(me, [me, blocker], loaded({ 1: rel({ blocked_by: [10] }) }));
    expect(out).toContain('data-block="blocked"');
    expect(out).toContain('href="#/task/10"');
    expect(out).toContain("實作");
    expect(out).not.toContain("主任務掛的");
  });

  it("主任務擋：標「主任務掛的」", () => {
    const me = task(1);
    const out = html(me, [me, blocker], loaded({ 1: rel({ parent: 5 }), 5: rel({ blocked_by: [10] }) }));
    expect(out).toContain('href="#/task/10"');
    expect(out).toContain("主任務掛的");
  });

  it("擋住者不在清單：寫「所在站讀不到」，仍列編號", () => {
    const me = task(1);
    const out = html(me, [me], loaded({ 1: rel({ blocked_by_unlisted: [99] }) }));
    expect(out).toContain('href="#/task/99"');
    expect(out).toContain("所在站讀不到");
  });

  it("待裁決：寫來源，不畫在等", () => {
    const me = task(1, { box: "待裁決", ps: "waiting", stopped_from: "上線" });
    const out = html(me, [me], loaded({ 1: rel() }));
    expect(out).toContain('data-block="blocked"');
    expect(out).toContain("上線站停下");
    expect(out).not.toContain("在等");
  });

  it("待裁決讀不出來源：寫「來源不明」，關係讀不到也照樣顯示", () => {
    const me = task(1, { box: "待裁決", ps: "waiting", stopped_from: "來源不明" });
    const out = html(me, [me], { phase: "failed", reason: "x" });
    expect(out).toContain("來源不明");
  });

  it("不知道在不在等", () => {
    const me = task(1);
    const out = html(me, [me], { phase: "failed", reason: "x" });
    expect(out).toContain("讀不到擋住者，不知道在不在等");
  });

  it("什麼都沒有：整段不畫", () => {
    const me = task(1);
    expect(html(me, [me], loaded({ 1: rel() }))).toBe("");
    expect(html(me, [me], loaded({ 1: rel() }))).not.toContain("data-block");
  });

  it("不新增按鈕", () => {
    const me = task(1);
    const out = html(me, [me, blocker], loaded({ 1: rel({ blocked_by: [10] }) }));
    expect(out).not.toMatch(/<button(?![^>]*help-button)/);
  });

  it("決定頁的 Now：待裁決補來源", () => {
    const me = task(1, { box: "待裁決", ps: "waiting", stopped_from: "上線" });
    const out = renderToStaticMarkup(
      <TestShell>
        <Now task={me} spec={{ phase: "idle" }} onSpecDone={() => {}} />
      </TestShell>,
    );
    expect(out).toContain("來源：上線站停下");
  });
});
