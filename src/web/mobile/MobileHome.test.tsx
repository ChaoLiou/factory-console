// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { act } from "react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Box, Task, TaskState, WaitingItem } from "../../shared/model.ts";
import { sortInBox } from "../map/PipelineMap.tsx";
import { cleanupTestRoots, createTestRoot } from "../testRoots.ts";
import { MobileHome, waitingCards, type SpecRef } from "./MobileHome.tsx";

const NOW = "2026-01-10T12:00:00Z";

beforeAll(() => {
  // jsdom 沒有 matchMedia（Mantine 要用）。補一個不做事的。
  window.matchMedia = ((query: string) => ({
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
});

afterEach(() => {
  expect(cleanupTestRoots(), "測試結束時還有沒清掉的計時器").toBe(0);
  document.body.innerHTML = "";
});

function task(number: number, box: Box, state: TaskState, since: string | null, items: WaitingItem[], title = `任務 ${number}`): Task {
  return {
    number,
    title,
    body: "",
    state: "open",
    status_labels: [],
    kind_labels: [],
    line: { waiting: items.map((i) => i.text), waiting_items: items },
    label_events: [],
    place: { box, state, since },
    pulls: [],
    severity: { level: null, labels: [], conflict: false },
  } as unknown as Task;
}

const gate: WaitingItem = { kind: "spec-gate", text: "核准或退回 design", gate: "design" };
const ask: WaitingItem = { kind: "triage-question", text: "回答分辨站的提問" };
const other: WaitingItem = { kind: "other", text: "看證據，然後合併或退回" };

const LONG = `很長的標題${"Supercalifragilistic".repeat(6)}`;

const tasks: Task[] = [
  task(1, "規格關卡", "waiting", "2026-01-10T09:00:00Z", [gate]),
  task(2, "待補充", "waiting", "2026-01-09T09:00:00Z", [ask]),
  task(3, "驗證關卡", "waiting", "2026-01-10T10:00:00Z", [other], LONG),
  task(4, "實作", "running", "2026-01-10T11:00:00Z", []),
  task(5, "規格關卡", "waiting", "2026-01-10T08:00:00Z", [gate]),
];
const specs: SpecRef[] = [{ name: "console", issue: 1 }];

async function mount(props: Partial<Parameters<typeof MobileHome>[0]> = {}): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createTestRoot(host);
  await act(async () => {
    root.render(
      <MantineProvider>
        <MobileHome tasks={tasks} now={NOW} failure={null} specs={specs} {...props} />
      </MantineProvider>,
    );
  });
  return host;
}

const cards = (h: HTMLElement): HTMLElement[] => [...h.querySelectorAll<HTMLElement>("article")];

describe("手機首頁的前情知識入口", () => {
  const link = (h: HTMLElement): HTMLAnchorElement | null =>
    [...h.querySelectorAll<HTMLAnchorElement>("a")].find((a) => a.textContent === "前情知識") ?? null;

  it("有任務、沒有任務、讀取中、讀取失敗，都找得到，連到 #/m/learn", async () => {
    for (const props of [{}, { tasks: [] }, { tasks: null }, { failure: "壞了" }]) {
      const host = await mount(props);
      expect(link(host)?.getAttribute("href"), JSON.stringify(props)).toBe("#/m/learn");
      host.remove();
    }
  });
});

describe("手機首頁", () => {
  it("卡片數量等於電腦版 line.waiting.length > 0 的任務數，順序與 sortInBox 相同", async () => {
    const host = await mount();
    const expected = tasks.filter((t) => t.line.waiting.length > 0).sort(sortInBox);
    expect(waitingCards(tasks).map((t) => t.number)).toEqual(expected.map((t) => t.number));
    expect(cards(host)).toHaveLength(4);
    const nos = cards(host).map((c) => /#(\d+)/.exec(c.querySelector(".m-card-title")!.textContent!)![1]);
    expect(nos).toEqual(expected.map((t) => String(t.number)));
  });

  it("卡片有種類、等待時間、編號與標題、一句要做什麼", async () => {
    const host = await mount();
    const c = cards(host).find((x) => x.textContent!.includes("#2"))!;
    expect(c.querySelector(".m-card-kind")!.textContent).toBe("分辨站的提問");
    expect(c.querySelector(".m-card-wait")!.textContent).toContain("已等 1 天 3 小時");
    expect(c.querySelector(".m-card-title")!.textContent).toContain("任務 2");
    expect(c.querySelector(".m-card-what")!.textContent).toBe("回答分辨站的提問");
  });

  it("手機首頁的導覽與按鈕用「待決定」「決定」，與桌面首頁同一組詞", async () => {
    const host = await mount();
    expect(host.querySelector("section")!.getAttribute("aria-label")).toBe("待決定");
    expect(cards(host)[0]!.querySelector("a")!.textContent).toBe("決定");
  });

  it("spec-gate 連 #/m/spec/<功能名稱>；triage-question 連 #/m/answer/<編號>", async () => {
    const host = await mount();
    const byNo = (n: number): HTMLElement => cards(host).find((x) => x.textContent!.includes(`#${n}　`))!;
    expect(byNo(1).querySelector(".m-card-kind")!.textContent).toBe("規格關卡：design");
    expect(byNo(1).querySelector("a")!.getAttribute("href")).toBe("#/m/spec/console");
    expect(byNo(2).querySelector("a")!.getAttribute("href")).toBe("#/m/answer/2");
  });

  it("spec-gate 找不到對應的功能就當 other：回電腦做，沒有連結", async () => {
    const host = await mount();
    const c = cards(host).find((x) => x.textContent!.includes("#5　"))!;
    expect(c.dataset.kind).toBe("other");
    expect(c.textContent).toContain("回電腦做");
    expect(c.querySelector("a")).toBeNull();
    expect(c.querySelector("button")).toBeNull();
  });

  it("other 卡片寫「回電腦做」，沒有 a 與 button", async () => {
    const host = await mount();
    const c = cards(host).find((x) => x.textContent!.includes("#3　"))!;
    expect(c.querySelector(".m-card-kind")!.textContent).toBe("看證據，然後合併或退回");
    expect(c.textContent).toContain("回電腦做");
    expect(c.querySelector("a")).toBeNull();
    expect(c.querySelector("button")).toBeNull();
  });

  it("異常任務：列在待決定、寫出原因與「回電腦做」，沒有「決定」連結", async () => {
    const reason: WaitingItem = { kind: "other", text: "異常：多狀態（同時帶兩個以上狀態標籤）" };
    const anomaly = task(9, "異常", "waiting", null, [reason]);
    const host = await mount({ tasks: [anomaly] });
    expect(cards(host)).toHaveLength(1);
    const c = cards(host)[0]!;
    expect(c.querySelector(".m-card-kind")!.textContent).toBe(reason.text);
    expect(c.textContent).toContain("回電腦做");
    expect(c.querySelector("a")).toBeNull();
    expect(c.textContent).not.toContain("決定");
  });

  it("長標題完整出現在畫面上", async () => {
    const host = await mount();
    expect(host.textContent).toContain(LONG);
  });

  it("沒有任何一筆：寫「沒有待決定的」", async () => {
    const host = await mount({ tasks: [tasks[3] as Task] });
    // MantineProvider 會在容器裡放一個 <style>，它的文字不算畫面。
    const shown = [...host.querySelectorAll("style")].reduce((t, s) => t.replace(s.textContent ?? "", ""), host.textContent ?? "");
    expect(shown).toBe("沒有待決定的前情知識");
    expect(cards(host)).toHaveLength(0);
  });

  it("讀取失敗：寫失敗與原因，不畫成空清單", async () => {
    const host = await mount({ tasks: null, failure: "HTTP 502 讀不到" });
    expect(host.textContent).toContain("讀取失敗");
    expect(host.textContent).toContain("HTTP 502 讀不到");
    expect(host.textContent).not.toContain("沒有待決定的");
  });
});
