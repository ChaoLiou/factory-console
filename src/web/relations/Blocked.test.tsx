import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Relations, Task } from "../../shared/model.ts";
import { LineView } from "../line/LineView.tsx";
import { TestShell } from "../testing.tsx";
import type { RelationsState } from "./useRelations.ts";
import { Blocked } from "./Blocked.tsx";

const line = { stations: [], edges: [], current: null, previous_state: null, anomaly: false, anomaly_reasons: [], unknown_labels: [], waiting: [] };
const task = (number: number, state: "open" | "closed"): Task =>
  ({ number, title: `範例：${number}`, body: "", state, status_labels: [], kind_labels: [], line, label_events: [], pulls: [] }) as unknown as Task;
const rel = (o: Partial<Relations>): Relations => ({ status: "ok", parent: null, children: [], blocked_by: [], blocked_by_unlisted: [], blocks: [], mentioned_by: [], ...o });
const render = (n: React.ReactNode): string => renderToStaticMarkup(<TestShell>{n}</TestShell>);

const all = [task(1, "open"), task(2, "closed"), task(3, "open"), task(4, "open")];

describe("Blocked", () => {
  it("有還開著的擋住者：標「等待」，只列開著的編號", () => {
    const html = render(<Blocked blockedBy={[1, 2, 3]} tasks={all} />);
    expect(html).toMatch(/等待 </);
    expect(html).not.toContain("等待中");
    expect(html).not.toContain("等待：");
    expect(html).toMatch(/<a[^>]*href="#task-1"[^>]*>#1</);
    expect(html).toMatch(/<a[^>]*href="#task-3"[^>]*>#3</);
    expect(html).not.toContain("#2");
  });

  it("擋住者全部已關掉：沒有「等待中」", () => {
    expect(render(<Blocked blockedBy={[2]} tasks={all} />)).toBe("");
  });

  it("擋住者不在清單裡：不標", () => {
    expect(render(<Blocked blockedBy={[99]} tasks={all} />)).toBe("");
  });

  it("沒有擋住者：不畫", () => {
    expect(render(<Blocked blockedBy={[]} tasks={all} />)).toBe("");
  });

  it("沒給 relations：每個 #N 寫「關聯未知」", () => {
    const html = render(<Blocked blockedBy={[1, 3]} tasks={all} />);
    expect(html.match(/關聯未知/g)?.length).toBe(2);
  });

  it("給了 relations：狀態字與詳細頁相同，holding 旁寫「也等待」", () => {
    const placed = (n: number, state: "queued" | "running"): Task =>
      ({ ...task(n, "open"), place: { box: "實作", state, since: null, blocker_station: true, stopped_from: null } }) as unknown as Task;
    const tasks = [placed(1, "running"), placed(3, "queued"), placed(5, "running")];
    const relations: RelationsState = {
      phase: "loaded",
      status: "ok",
      relations: { 3: rel({ blocked_by: [5] }) },
    };
    const html = render(<Blocked blockedBy={[1, 3]} tasks={tasks} relations={relations} />);
    expect(html).toContain("進行中");
    expect(html).toMatch(/也等待 </);
    expect(html).not.toContain("也等待中");
    expect(html).toContain("#5");
    expect(html).not.toContain("關聯未知");
  });

  it("任務卡上：ok 且有開著的擋住者才有，讀不到時沒有", () => {
    const ok = render(<LineView task={all[3]!} relation={rel({ blocked_by: [1] })} tasks={all} />);
    expect(ok).toMatch(/等待 </);
    expect(ok).toContain("關聯未知");
    const withRel = render(
      <LineView task={all[3]!} relation={rel({ blocked_by: [1] })} relations={{ phase: "loaded", status: "ok", relations: {} }} tasks={all} />,
    );
    expect(withRel).toContain("關聯未知");
    const bad = render(<LineView task={all[3]!} relation={rel({ status: "unreadable", blocked_by: [] })} tasks={all} />);
    expect(bad).not.toContain("等待中");
  });
});
