import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Relations, Task } from "../../shared/model.ts";
import { LineView } from "../line/LineView.tsx";
import { TestShell } from "../testing.tsx";
import { Children } from "./Children.tsx";
import { ParentLink } from "./ParentLink.tsx";

const line = (current: string | null, anomaly = false) =>
  ({ stations: [], edges: [], current, previous_state: null, anomaly, anomaly_reasons: [], unknown_labels: [], waiting: [], waiting_items: [] }) as Task["line"];
const task = (number: number, title: string, state: "open" | "closed", current: string | null, anomaly = false): Task =>
  ({ number, title, body: "", state, status_labels: [], kind_labels: [], severity: { level: null, labels: [], conflict: false }, line: line(current, anomaly), label_events: [], place: null, pulls: [] }) as Task;
const rel = (o: Partial<Relations>): Relations => ({ status: "ok", parent: null, children: [], blocked_by: [], blocked_by_unlisted: [], blocks: [], mentioned_by: [], ...o });
const render = (n: React.ReactNode): string => renderToStaticMarkup(<TestShell>{n}</TestShell>);

const all = [
  task(1, "範例：父", "open", "實作"),
  task(2, "範例：子甲", "closed", "監控"),
  task(3, "範例：子乙", "open", null),
  task(4, "範例：子丙", "open", "審查", true),
];

describe("Children", () => {
  it("沒有子任務：沒有展開也沒有合計", () => {
    const html = render(<Children children={[]} tasks={all} />);
    expect(html).not.toContain("<details");
    expect(html).not.toContain("已關掉");
    expect(html).toBe("");
  });

  it("父任務：收合時有進度合計，列出每一筆的編號、標題、所在的站", () => {
    const html = render(<Children children={[2, 3, 4]} tasks={all} />);
    expect(html).toContain("<details");
    expect(html).toContain("已關掉 1 ／ 3");
    expect(html).toContain("#2");
    expect(html).toContain("範例：子甲");
    expect(html).toContain("監控");
    expect(html).toContain("範例：子乙");
    expect(html).toContain("不明");
    expect(html).toContain("範例：子丙");
    expect(html).toContain("異常");
  });

  it("子任務的編號連到 #task-<編號>", () => {
    const html = render(<Children children={[2]} tasks={all} />);
    expect(html).toMatch(/<a[^>]*href="#task-2"[^>]*>#2</);
  });

  it("不在清單裡的子任務：不列，也不計入總數", () => {
    const html = render(<Children children={[2, 99]} tasks={all} />);
    expect(html).toContain("已關掉 1 ／ 1");
    expect(html).not.toContain("#99");
  });
});

describe("ParentLink", () => {
  it("子任務的卡上有父任務的連結", () => {
    const html = render(<ParentLink parent={1} />);
    expect(html).toMatch(/<a[^>]*href="#task-1"/);
    expect(html).toContain("父任務");
  });
  it("沒有父任務：不畫", () => {
    expect(render(<ParentLink parent={null} />)).toBe("");
  });
});

describe("LineView 的關係區", () => {
  it("父任務的卡有子任務清單；子任務的卡有父任務連結", () => {
    const relations: Record<number, Relations> = { 1: rel({ children: [2, 3] }), 2: rel({ parent: 1 }) };
    const card = (n: number, t: Task) =>
      render(<LineView task={t} relation={relations[n]} tasks={all} />);
    const parent = card(1, all[0]!);
    expect(parent).toContain("已關掉 1 ／ 2");
    expect(parent).not.toContain("父任務");
    const child = card(2, all[1]!);
    expect(child).toMatch(/href="#task-1"/);
    expect(child).not.toContain("<details");
  });
  it("讀不到時：不畫子任務也不畫父任務", () => {
    const html = render(<LineView task={all[0]!} relation={rel({ status: "unreadable" })} tasks={all} />);
    expect(html).not.toContain("<details");
    expect(html).not.toContain("父任務");
  });
});
