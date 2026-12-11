// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { GateSettings, Task } from "../../shared/model.ts";
import { deriveSeverity } from "../../shared/severity.ts";
import { Header } from "../decide/Header.tsx";
import { MobileHome } from "../mobile/MobileHome.tsx";
import { Providers } from "../Providers.tsx";
import { GateSettingsContext } from "../settings/GateSettingsContext.tsx";
import { StatusRow } from "../standing/StatusRow.tsx";
import { WaitingList } from "../standing/WaitingList.tsx";
import { cleanupTestRoots, createTestRoot } from "../testRoots.ts";
import { HandlingNote, noteText } from "./AutoMark.tsx";

const NOW = "2026-01-10T12:00:00Z";
const settings = {
  status: "ok",
  gates: [],
  presets: [],
  cells: { requirements: "stop", design: "auto", tasks: "stop", review: "stop", verify: "auto" },
  reviewed_label: "fac-gate-reviewed",
} as unknown as GateSettings;

const LONG = "很長的標題".repeat(20);

function task(n: number, cell: "design" | "requirements", title = `任務 ${n}`): Task {
  return {
    number: n,
    title,
    body: "",
    state: "open",
    status_labels: [],
    gate_labels: [],
    kind_labels: [],
    line: { waiting: ["核准"], edges: [], waiting_items: [{ kind: "spec-gate", text: "核准", gate: cell, cell }] },
    label_events: [],
    place: { box: "規格關卡", state: "waiting", since: "2026-01-09T00:00:00Z" },
    pulls: [],
    severity: deriveSeverity(["fac-sev-normal"]),
  } as unknown as Task;
}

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
  vi.unstubAllGlobals();
  expect(cleanupTestRoots(), "測試結束時還有沒清掉的計時器").toBe(0);
  document.body.innerHTML = "";
  document.head.innerHTML = "";
});

async function mount(node: ReactNode): Promise<HTMLElement> {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("[]", { status: 200 })));
  const host = document.createElement("div");
  document.body.append(host);
  await act(async () => {
    createTestRoot(host).render(
      <Providers>
        <GateSettingsContext.Provider value={settings}>{node}</GateSettingsContext.Provider>
      </Providers>,
    );
  });
  return host;
}

function parked(n: number): Task {
  return { ...task(n, "design"), status_labels: ["fac-needs-decision"], body: "先放著，等廠主說開始。\n其他", line: { waiting: ["待裁決"], edges: [], waiting_items: [] } } as unknown as Task;
}

describe("HandlingNote：三種都畫", () => {
  it("auto 寫卡在哪一關與派工會自動過", async () => {
    const host = await mount(<HandlingNote handling="auto" gate="設計" />);
    expect(host.textContent).toContain("卡在設計，派工會自動過");
    expect(host.querySelectorAll("[data-auto-mark]")).toHaveLength(1);
  });

  it("parked 寫說開始就會跑，不急", async () => {
    const host = await mount(<HandlingNote handling="parked" />);
    expect(host.textContent).toContain("說開始就會跑，不急");
  });

  it("owner 不再是什麼都不畫", async () => {
    const host = await mount(<HandlingNote handling="owner" what="補充資料" />);
    expect(host.textContent).toBe("補充資料");
    expect(host.querySelector('[data-handling-note="owner"]')).not.toBeNull();
  });

  it("noteText：待補充寫補充資料，待裁決寫裁決，規格關卡寫核准設計", () => {
    expect(noteText({ ...task(1, "design"), status_labels: ["fac-needs-info"] } as Task).what).toBe("補充資料");
    expect(noteText({ ...task(1, "design"), status_labels: ["fac-needs-decision"] } as Task).what).toBe("裁決");
    expect(noteText(task(1, "design")).what).toBe("核准設計");
    expect(noteText(task(1, "design")).gate).toBe("設計");
  });
});

describe("三處分三段", () => {
  const tasks = [task(1, "requirements"), parked(3), task(2, "design")];
  const titles = (host: HTMLElement): string[] => [...host.querySelectorAll("[data-handling-section]")].map((e) => e.textContent ?? "");

  it("待決定那一區：三個段標題與筆數，順序要介入、待開工、代處理", async () => {
    const host = await mount(<WaitingList tasks={tasks} now={NOW} />);
    expect(titles(host)).toEqual(["要你介入1 筆", "待開工，等你說開始1 筆", "代處理，不用管1 筆"]);
    const cards = [...host.querySelectorAll(".waiting-card")];
    expect(cards.map((c) => c.getAttribute("data-handling-of"))).toEqual(["owner", "parked", "auto"]);
    expect(cards[1]!.textContent).toContain("說開始就會跑，不急");
    expect(cards[2]!.textContent).toContain("卡在設計，派工會自動過");
  });

  it("某一段 0 筆時標題與「0 筆」仍在", async () => {
    const host = await mount(<WaitingList tasks={[task(2, "design")]} now={NOW} />);
    expect(titles(host)).toEqual(["要你介入0 筆", "待開工，等你說開始0 筆", "代處理，不用管1 筆"]);
  });

  it("一百字標題下每一筆說明完整，且說明不帶截斷樣式", async () => {
    const host = await mount(<WaitingList tasks={[task(1, "requirements", LONG), parked(3)]} now={NOW} />);
    const notes = [...host.querySelectorAll<HTMLElement>(".waiting-card .handling-note")];
    expect(notes.map((n) => n.textContent)).toEqual(["核准需求", "說開始就會跑，不急"]);
    expect(host.querySelector(".waiting-title")?.getAttribute("title")).toBe(LONG);
  });

  it("手機首頁同樣三段", async () => {
    const host = await mount(<MobileHome tasks={tasks} now={NOW} failure={null} specs={[]} />);
    expect(titles(host)).toEqual(["要你介入1 筆", "待開工，等你說開始1 筆", "代處理，不用管1 筆"]);
    const cards = [...host.querySelectorAll(".m-card")];
    expect(cards).toHaveLength(3);
    expect(cards[2]!.querySelector("[data-auto-mark]")?.textContent).toContain("卡在設計");
  });

  it("手機首頁 0 筆的段也寫", async () => {
    const host = await mount(<MobileHome tasks={[parked(3)]} now={NOW} failure={null} specs={[]} />);
    expect(titles(host)).toEqual(["要你介入0 筆", "待開工，等你說開始1 筆", "代處理，不用管0 筆"]);
  });

  it("待決定卡的輪播：代處理短標沿用，要介入不畫", async () => {
    const host = await mount(<StatusRow tasks={[task(2, "design")]} now={NOW} gaps={[]} />);
    expect(host.querySelector('[data-cell="waiting"] .status-item [data-auto-mark]')?.textContent).toContain("代處理");
    const owner = await mount(<StatusRow tasks={[task(1, "requirements")]} now={NOW} gaps={[]} />);
    expect(owner.querySelector('[data-cell="waiting"] [data-auto-mark]')).toBeNull();
  });

  it("決定頁頭：種類與同一句", async () => {
    const p = await mount(<Header task={parked(3)} now={NOW} handling="parked" />);
    const head = p.querySelector("[data-block='decide-header']")!;
    expect(head.querySelector("[data-handling-kind]")?.textContent).toBe("待開工");
    expect(head.textContent).toContain("說開始就會跑，不急");
    document.body.innerHTML = "";
    const a = await mount(<Header task={task(2, "design")} now={NOW} handling="auto" />);
    expect(a.querySelector("[data-handling-kind]")?.textContent).toBe("代處理");
    expect(a.textContent).toContain("卡在設計，派工會自動過");
    document.body.innerHTML = "";
    const o = await mount(<Header task={task(1, "requirements")} now={NOW} handling="owner" />);
    expect(o.querySelector("[data-handling-kind]")?.textContent).toBe("要你介入");
    expect(o.querySelector('[data-handling-note="owner"]')?.textContent).toBe("核准需求");
  });
});

describe("長標題", () => {
  it("標記文字仍在 DOM，且標記不被縮（flex-shrink: 0）", async () => {
    const host = await mount(<StatusRow tasks={[task(2, "design", LONG)]} now={NOW} gaps={[]} />);
    const mark = host.querySelector<HTMLElement>("[data-auto-mark]")!;
    expect(mark.textContent).toContain("代處理");
    // jsdom 不載入 styles.css：標記自己要帶 class，樣式表另由下面這條檢查。
    expect(mark.className).toContain("auto-mark");
  });

  it("styles.css 裡 .auto-mark 是 flex-shrink: 0 且不換行", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const css = readFileSync(join(process.cwd(), "src/web/styles.css"), "utf8");
    const block = /\.auto-mark\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(block).toMatch(/flex-shrink:\s*0|flex:\s*none/);
    expect(block).toMatch(/white-space:\s*nowrap/);
  });
});
