import { join, resolve } from "node:path";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Task } from "../../shared/model.ts";
import { createApp } from "../../server/app.ts";
import { loadDispatchTable } from "../../server/line/table.ts";
import { dispatchStatePath, readDispatchState } from "../../server/local/dispatch-state.ts";
import { createSeedSource } from "../../server/source/seed.ts";
import { DispatchView } from "../dispatch/DispatchButton.tsx";
import { LineView } from "../line/LineView.tsx";
import { Home } from "../Home.tsx";
import { TestShell } from "../testing.tsx";
import { Merge, mergeBlockers } from "./Merge.tsx";
import { NewTask } from "./NewTask.tsx";
import { Review, riskCell } from "./Review.tsx";
import { stepBackOf } from "./StepBack.tsx";

const ROOT = resolve(import.meta.dirname, "..", "..", "..");
const seedDir = join(ROOT, "seed");

async function loadSeedTasks(): Promise<Task[]> {
  const app = createApp({
    port: 4870,
    repo: "seed/example",
    source: "seed",
    hasCredential: () => false,
    webRoot: "/nonexistent",
    reader: createSeedSource(seedDir),
    line: {
      table: loadDispatchTable(ROOT),
      account: "seed-owner",
      dispatchRecords: () => readDispatchState(dispatchStatePath({ source: "seed", local_path: ROOT, seedDir })),
      traces: () => ({ get: () => [] }),
    },
  });
  const res = await app.request("/api/tasks", { headers: { Host: "127.0.0.1:4870" } });
  return ((await res.json()) as { tasks: Task[] }).tasks;
}

const tasks = await loadSeedTasks();
const task = (n: number): Task => tasks.find((t) => t.number === n) as Task;
const render = (el: ReactNode): string => renderToStaticMarkup(<TestShell>{el}</TestShell>);
const panel = (n: number, station: string): string =>
  render(<LineView task={task(n)} initialSelected={station} />).split('class="station-panel"')[1] ?? "";
// Mantine 的按鈕裡面有子元素，取文字時把標籤拿掉。
const buttons = (html: string): string[] =>
  [...html.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map((m) => (m[1] as string).replace(/<[^>]*>/g, ""));

describe("6.1 控件是 Mantine 的", () => {
  it("按鈕、輸入框、文字區、下拉都帶 Mantine 的 class", () => {
    const form = render(<NewTask />);
    expect(form).toContain("mantine-Button-root");
    expect(form).toContain("mantine-TextInput-input");
    expect(form).toContain("mantine-Textarea-input");
    expect(render(<LineView task={task(102)} initialSelected="分辨" />)).toContain("mantine-NativeSelect-input");
    expect(render(<Review pull={task(110).pulls[0]!} diff="" />)).toContain("mantine-Textarea-input");
    const dispatch = render(<DispatchView run={null} onRun={() => {}} />);
    expect(dispatch).toContain("mantine-Button-root");
  });
});

describe("7.3 退回上一個標籤", () => {
  it("剛開的任務沒有退回按鈕", () => {
    expect(stepBackOf(task(101))).toBeNull();
    expect(buttons(panel(101, "實作")).join("")).not.toContain("退回");
  });

  it("帶兩個狀態標籤的那筆沒有退回按鈕", () => {
    expect(stepBackOf(task(111))).toBeNull();
    for (const s of ["分辨", "實作", "審查", "驗證", "上線", "監控"]) {
      expect(buttons(panel(111, s)).join(""), s).not.toContain("退回");
    }
  });

  it("按鈕寫「從 X 退回 Y」，X 是現在的狀態標籤，Y 是上一個", () => {
    expect(stepBackOf(task(112))).toEqual({ from: "fac-ready", to: "fac-review-flagged" });
    expect(buttons(panel(112, "實作"))).toEqual(["從 fac-ready 退回 fac-review-flagged"]);
  });

  it("關掉的任務沒有退回按鈕", () => {
    expect(stepBackOf(task(113))).toBeNull();
  });

  it("實作、上線、監控三站的資訊面板裡 button 只有退回那一顆", () => {
    for (const s of ["實作", "上線", "監控"]) {
      const b = buttons(panel(112, s));
      expect(b, s).toHaveLength(1);
      expect(b[0], s).toContain("退回");
    }
  });
});

describe("7.1 入口與分辨", () => {
  it("首頁有開新任務的表單，表單裡沒有標籤欄位", () => {
    const html = render(<NewTask />);
    expect(html).toContain("開任務");
    expect(html).not.toContain("fac-");
    const home = render(<Home tasks={tasks} />);
    expect(home).toContain("開新任務");
  });

  it("fac-needs-info 的任務在分辨站旁顯示提問與回答", () => {
    const html = panel(104, "分辨");
    expect(html).toContain("分辨站的提問");
    expect(buttons(html)).toContain("送出回答");
  });

  it("fac-needs-decision 只給 fac-triage 與 fac-wont-do 兩個決定，沒有五選一的改判", () => {
    const html = panel(105, "分辨");
    expect(html).toContain("fac-triage");
    expect(html).toContain("fac-wont-do");
    expect(html).not.toContain("fac-ready");
    expect(html).not.toContain("改判狀態");
  });

  it("改判的狀態選項只有五個、類型選項只有四個", () => {
    const html = panel(102, "分辨");
    const select = (label: string): string[] => {
      // Mantine 的標籤與 <select> 之間隔著包裝元素。
      const m = new RegExp(`${label}[\\s\\S]*?<select[^>]*>([\\s\\S]*?)</select>`).exec(html);
      return [...(m?.[1] ?? "").matchAll(/<option value="([^"]+)"/g)].map((x) => x[1] as string);
    };
    // 現在是 fac-ready，所以五個裡剩四個可選；沒有 fac-in-pr 之類的。
    expect(select("改判狀態")).toEqual(["fac-needs-spec", "fac-needs-info", "fac-needs-decision", "fac-wont-do"]);
    // 現在是 fac-kind-copy，四個裡剩三個。
    expect(select("改判類型")).toEqual(["fac-kind-bug", "fac-kind-feature", "fac-kind-chore"]);
  });
});

describe("7.2 審查與驗證", () => {
  it("證據 commit 過期的 PR（任務 108）畫面上沒有合併按鈕", () => {
    const html = panel(108, "驗證");
    expect(html).toContain("不算數");
    expect(buttons(html).some((b) => b.includes("合併"))).toBe(false);
  });

  describe("合併按鈕的條件", () => {
    const base = task(110);
    const pull = base.pulls[0]!;
    const withStatus = (status: string[]): Task => ({ ...base, status_labels: status });
    const withCi = (ci: "success" | "failure" | "pending" | "none") => ({ ...pull, ci });

    it("審查做過、CI 綠、證據算數：沒有任何擋的理由", () => {
      expect(mergeBlockers(withStatus(["fac-review-clean"]), pull)).toEqual([]);
      expect(mergeBlockers(withStatus(["fac-review-flagged"]), pull)).toEqual([]);
    });
    it("任務還沒審查：寫出這一件，沒有按鈕", () => {
      const t = withStatus(["fac-in-pr"]);
      expect(mergeBlockers(t, pull)).toEqual(["任務還沒有審查"]);
      const html = render(<Merge task={t} pull={pull} />);
      expect(html).toContain("任務還沒有審查");
      expect(html).not.toContain("<button");
    });
    it("CI 紅：寫出這一件，沒有按鈕", () => {
      const html = render(<Merge task={withStatus(["fac-review-clean"])} pull={withCi("failure")} />);
      expect(html).toContain("CI 是紅的");
      expect(html).not.toContain("<button");
    });
    it("沒有 CI：有按鈕，而且標出「沒有 CI」", () => {
      const html = render(<Merge task={withStatus(["fac-review-clean"])} pull={withCi("none")} />);
      expect(html).toContain("沒有 CI");
      expect(html).toContain("<button");
    });
    it("兩件都不成立時兩件都寫", () => {
      expect(mergeBlockers(withStatus(["fac-in-pr"]), withCi("failure"))).toEqual(["任務還沒有審查", "CI 是紅的"]);
    });
  });

  it("證據算數的 PR（任務 110）有合併按鈕，而且證據不點就展開", () => {
    const html = panel(110, "驗證");
    expect(buttons(html).some((b) => b.includes("合併 PR #203"))).toBe(true);
    expect(html).toMatch(/<details open="">/);
    expect(html).toContain("/api/pulls/203/evidence/shot.png");
  });

  it("審查頁最上面一行是風險說明的「落在哪一格」", () => {
    const pull = task(110).pulls[0]!;
    expect(riskCell(pull)).toBe("落在哪一格：好撤銷 × 大範圍。看風險說明與證據。");
    const html = render(<Review pull={pull} diff={"diff --git a b"} />);
    expect(html.indexOf("落在哪一格")).toBeGreaterThan(-1);
    expect(html.indexOf("落在哪一格")).toBeLessThan(html.indexOf("只動文字"));
    expect(html.indexOf("只動文字")).toBeLessThan(html.indexOf("diff --git a b"));
    expect(html.indexOf("diff --git a b")).toBeLessThan(html.indexOf("<textarea"));
  });

  it("審查站的面板有審查區，沒有再畫一份「風險說明」區塊，而且「落在哪一格」是審查區第一行", () => {
    const html = panel(110, "審查");
    expect(html).not.toContain('class="risk-note"');
    expect(html).toMatch(/<section[^>]*class="review"[^>]*><p class="risk-cell">落在哪一格/);
  });

  it("review 表單只有「送出評論」，沒有核准與要求修改", () => {
    const html = render(<Review pull={task(110).pulls[0]!} diff="" />);
    expect(buttons(html)).toEqual(["送出評論"]);
    expect(html).not.toMatch(/核准|要求修改|APPROVE|REQUEST_CHANGES|<select|type="radio"/);
  });
});
