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
import { AutoMark } from "./AutoMark.tsx";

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

describe("AutoMark", () => {
  it("auto 有文字「代處理」", async () => {
    const host = await mount(<AutoMark handling="auto" />);
    expect(host.textContent).toContain("代處理");
    expect(host.querySelectorAll("[data-auto-mark]")).toHaveLength(1);
  });

  it("owner 什麼都沒有", async () => {
    const host = await mount(<AutoMark handling="owner" />);
    expect(host.querySelector("[data-auto-mark]")).toBeNull();
    expect(host.textContent).toBe("");
  });
});

describe("四處都看得到標記，要介入的沒有", () => {
  const tasks = [task(1, "requirements"), task(2, "design")];

  it("待決定卡的項目（輪播第一筆是要介入，第二筆是代處理）", async () => {
    const auto = [task(2, "design")];
    const host = await mount(<StatusRow tasks={auto} now={NOW} gaps={[]} />);
    expect(host.querySelector('[data-cell="waiting"] .status-item [data-auto-mark]')?.textContent).toContain("代處理");
    const owner = await mount(<StatusRow tasks={[task(1, "requirements")]} now={NOW} gaps={[]} />);
    expect(owner.querySelector('[data-cell="waiting"] [data-auto-mark]')).toBeNull();
  });

  it("待決定那一區", async () => {
    const host = await mount(<WaitingList tasks={tasks} now={NOW} />);
    const cards = [...host.querySelectorAll(".waiting-card")];
    expect(cards).toHaveLength(2);
    expect(cards[0]!.querySelector("[data-auto-mark]")).toBeNull();
    expect(cards[1]!.querySelector("[data-auto-mark]")?.textContent).toContain("代處理");
  });

  it("手機首頁的卡", async () => {
    const host = await mount(<MobileHome tasks={tasks} now={NOW} failure={null} specs={[]} />);
    const cards = [...host.querySelectorAll(".m-card")];
    expect(cards).toHaveLength(2);
    expect(cards[0]!.querySelector("[data-auto-mark]")).toBeNull();
    expect(cards[1]!.querySelector("[data-auto-mark]")?.textContent).toContain("代處理");
  });

  it("決定頁頭", async () => {
    const auto = await mount(<Header task={task(2, "design")} now={NOW} handling="auto" />);
    expect(auto.querySelector("[data-block='decide-header'] [data-auto-mark]")?.textContent).toContain("代處理");
    document.body.innerHTML = "";
    const owner = await mount(<Header task={task(1, "requirements")} now={NOW} handling="owner" />);
    expect(owner.querySelector("[data-auto-mark]")).toBeNull();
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
