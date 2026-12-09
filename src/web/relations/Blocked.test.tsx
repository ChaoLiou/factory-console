import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Relations, Task } from "../../shared/model.ts";
import { LineView } from "../line/LineView.tsx";
import { TestShell } from "../testing.tsx";
import { Blocked } from "./Blocked.tsx";

const line = { stations: [], edges: [], current: null, previous_state: null, anomaly: false, anomaly_reasons: [], unknown_labels: [], waiting: [] };
const task = (number: number, state: "open" | "closed"): Task =>
  ({ number, title: `範例：${number}`, body: "", state, status_labels: [], kind_labels: [], line, label_events: [], pulls: [] }) as unknown as Task;
const rel = (o: Partial<Relations>): Relations => ({ status: "ok", parent: null, children: [], blocked_by: [], blocked_by_unlisted: [], blocks: [], mentioned_by: [], ...o });
const render = (n: React.ReactNode): string => renderToStaticMarkup(<TestShell>{n}</TestShell>);

const all = [task(1, "open"), task(2, "closed"), task(3, "open"), task(4, "open")];

describe("Blocked", () => {
  it("有還開著的擋住者：標「在等」，只列開著的編號", () => {
    const html = render(<Blocked blockedBy={[1, 2, 3]} tasks={all} />);
    expect(html).toContain("在等");
    expect(html).toMatch(/<a[^>]*href="#task-1"[^>]*>#1</);
    expect(html).toMatch(/<a[^>]*href="#task-3"[^>]*>#3</);
    expect(html).not.toContain("#2");
  });

  it("擋住者全部已關掉：沒有「在等」", () => {
    expect(render(<Blocked blockedBy={[2]} tasks={all} />)).toBe("");
  });

  it("擋住者不在清單裡：不標", () => {
    expect(render(<Blocked blockedBy={[99]} tasks={all} />)).toBe("");
  });

  it("沒有擋住者：不畫", () => {
    expect(render(<Blocked blockedBy={[]} tasks={all} />)).toBe("");
  });

  it("任務卡上：ok 且有開著的擋住者才有，讀不到時沒有", () => {
    const ok = render(<LineView task={all[3]!} relation={rel({ blocked_by: [1] })} tasks={all} />);
    expect(ok).toContain("在等");
    const bad = render(<LineView task={all[3]!} relation={rel({ status: "unreadable", blocked_by: [] })} tasks={all} />);
    expect(bad).not.toContain("在等");
  });
});
