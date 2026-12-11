// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Relations } from "../../shared/model.ts";
import { Providers } from "../Providers.tsx";
import { SubtaskProvider } from "../relations/SubtaskContext.tsx";
import type { RelationsState } from "../relations/useRelations.ts";
import { cleanupTestRoots, createTestRoot } from "../testRoots.ts";
import type { NotificationItem } from "../../shared/notify.ts";
import { Bell, IDLE_FEED } from "./Bell.tsx";
import { GateTip } from "./GateTip.tsx";
import type { ToastBatch } from "./matchToast.ts";
import type { BellFeed } from "./useBellFeed.ts";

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
});

afterEach(() => {
  expect(cleanupTestRoots()).toBe(0);
  document.body.innerHTML = "";
  localStorage.clear();
});

const rel = (parent: number | null): Relations => ({
  status: "ok",
  parent,
  children: [],
  blocked_by: [],
  blocked_by_unlisted: [],
  blocks: [],
  mentioned_by: [],
});
const TASKS = [
  { number: 1, title: "主任務" },
  { number: 2, title: "demo-feat 第 3 塊：做那件事" },
  { number: 3, title: "" },
];
const FEED: BellFeed = {
  ...IDLE_FEED,
  now: "2026-12-09T03:12:00.000Z",
  tabs: {
    unread: {
      phase: "ready",
      pages: [
        TASKS.slice(1).map(
          (x): NotificationItem => ({
            id: `${x.number}.decide.1780000000`,
            number: x.number,
            title: x.title,
            kind: "decision",
            level: null,
            from: { type: "box", box: "審查" },
            to: { type: "box", box: "審查關卡" },
            reason: null,
            at: "2026-12-09T03:07:45.000Z",
            handled: null,
          }),
        ),
      ],
      next: null,
      more: "idle",
    },
    all: { phase: "loading" },
  },
};
const TIP_FEED: BellFeed = {
  ...FEED,
  latest: async () => ({ items: FEED.tabs.unread.phase === "ready" ? FEED.tabs.unread.pages[0]! : [], now: "2026-12-09T03:12:00.000Z" }),
};
const TOAST: ToastBatch = {
  gates: TASKS.slice(1).map((x) => ({ number: x.number, title: x.title, gate: "驗證關卡", key: `${x.number}`, handling: "owner" })),
  problems: [],
};
const LOADED: RelationsState = { phase: "loaded", status: "ok", relations: { 1: rel(null), 2: rel(1), 3: rel(1) } };
const LOADING: RelationsState = { phase: "loading" };

async function mount(relations: RelationsState): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createTestRoot(host);
  await act(async () => {
    root.render(
      <Providers forceColorScheme="light">
        <SubtaskProvider tasks={TASKS} relations={relations}>
          <Bell feed={FEED} />
          <GateTip toast={TOAST} feed={TIP_FEED} permission="granted" />
        </SubtaskProvider>
      </Providers>,
    );
  });
  await act(async () => document.querySelector<HTMLButtonElement>('button[aria-label="通知"]')!.click());
  return host;
}

describe("鈴鐺與 GateTip 的子任務", () => {
  it("編號後緊接 of #M，標題去掉代號", async () => {
    await mount(LOADED);
    for (const sel of [".bell-list .bell-line", ".gate-tip .bell-line"]) {
      const row = document.querySelector<HTMLElement>(sel)!;
      expect(row.querySelector("span.of-parent")?.textContent).toBe("of #1");
      expect(row.textContent).toContain("#2 of #1 做那件事");
      expect(row.textContent).not.toContain("demo-feat");
    }
  });

  it("空標題仍寫（沒有標題）", async () => {
    await mount(LOADED);
    expect(document.querySelectorAll(".bell-list .bell-line")[1]!.textContent).toContain("（沒有標題）");
    expect(document.querySelectorAll(".gate-tip .bell-line")[1]!.textContent).toContain("（沒有標題）");
  });

  it("關係 loading：照原標題，沒有 of", async () => {
    await mount(LOADING);
    expect(document.querySelector(".of-parent")).toBeNull();
    expect(document.querySelector(".bell-list .bell-line")!.textContent).toContain("demo-feat 第 3 塊：做那件事");
    expect(document.querySelector(".gate-tip .bell-line")!.textContent).toContain("demo-feat 第 3 塊：做那件事");
  });
});
