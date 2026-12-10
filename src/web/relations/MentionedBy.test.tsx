import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Relations, Task } from "../../shared/model.ts";
import { LineView } from "../line/LineView.tsx";
import { TestShell } from "../testing.tsx";
import { MentionedBy } from "./MentionedBy.tsx";

const line = { stations: [], edges: [], current: null, previous_state: null, anomaly: false, anomaly_reasons: [], unknown_labels: [], waiting: [] };
const task = (number: number): Task =>
  ({ number, title: `範例：${number}`, body: "", state: "open", status_labels: [], kind_labels: [], line, label_events: [], pulls: [] }) as unknown as Task;
const rel = (o: Partial<Relations>): Relations => ({ status: "ok", parent: null, children: [], blocked_by: [], blocked_by_unlisted: [], blocks: [], mentioned_by: [], ...o });
const render = (n: React.ReactNode): string => renderToStaticMarkup(<TestShell>{n}</TestShell>);

const all = [task(1), task(2), task(3), task(4)];

describe("MentionedBy", () => {
  it("標題寫「提到它的」，每個編號是連結", () => {
    const html = render(<MentionedBy mentionedBy={[3, 4]} />);
    expect(html).toContain("提到它的");
    expect(html).toMatch(/<a[^>]*href="#task-3"[^>]*>#3</);
    expect(html).toMatch(/<a[^>]*href="#task-4"[^>]*>#4</);
  });

  it("沒有人提到它：不畫", () => {
    expect(render(<MentionedBy mentionedBy={[]} />)).toBe("");
  });

  it("同時有父任務與被提到：兩區各自存在、標題不同，整個畫面沒有「衍生」", () => {
    const html = render(<LineView task={all[1]!} relation={rel({ parent: 1, mentioned_by: [3] })} tasks={all} />);
    expect(html).toContain("父任務");
    expect(html).toContain("提到它的");
    expect(html).toMatch(/class="[^"]*parent-link/);
    expect(html).toMatch(/class="[^"]*mentioned-by/);
    expect(html).not.toContain("衍生");
  });

  it("讀不到時：不畫提到它的", () => {
    const html = render(<LineView task={all[1]!} relation={rel({ status: "unreadable", mentioned_by: [3] })} tasks={all} />);
    expect(html).not.toContain("提到它的");
  });

  it("新檔案沒有 <button>", () => {
    expect(readFileSync(new URL("./MentionedBy.tsx", import.meta.url), "utf8")).not.toMatch(/<button|Button/);
  });
});
