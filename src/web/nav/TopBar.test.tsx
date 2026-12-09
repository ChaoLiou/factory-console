// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Box, Console, Task } from "../../shared/model.ts";
import { COLOR_SCHEME_KEY } from "../colorScheme.ts";
import { Providers } from "../Providers.tsx";
import type { Route } from "../route.ts";
import { Shell } from "../Shell.tsx";
import { WaitingList } from "../standing/WaitingList.tsx";
import { cleanupTestRoots, createTestRoot } from "../testRoots.ts";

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
  expect(cleanupTestRoots(), "測試結束時還有沒清掉的計時器").toBe(0);
  document.body.innerHTML = "";
  document.head.innerHTML = "";
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

const info: Console = { repo: "o/r", has_credential: false, source: "seed", now: "2026-01-01T03:20:00Z" };

function waiting(n: number): Task {
  return {
    number: n,
    title: `任務${n}`,
    body: "",
    state: "open",
    status_labels: [],
    kind_labels: [],
    line: { waiting: [] },
    label_events: [],
    place: { box: "審查關卡" as Box, state: "waiting", since: `2026-01-01T00:${String(n % 60).padStart(2, "0")}:00Z` },
    pulls: [],
    severity: { level: null, labels: [], conflict: false },
  } as unknown as Task;
}

// fetch 的樣子：/api/dispatch 讀狀態回「沒在跑」，其餘一律記下來。
function stubFetch(): ReturnType<typeof vi.fn> {
  const f = vi.fn(async (url: string) => {
    if (url === "/api/dispatch") return new Response(JSON.stringify({ running: false, jobs: [], others: [], stderr: "" }));
    return new Response(JSON.stringify({ ok: true }));
  });
  vi.stubGlobal("fetch", f);
  return f;
}

async function render(
  opts: {
    info?: Console | null;
    route?: Route;
    tasks?: Task[];
    poll?: { lastOk: string | null; intervalMs: number; stale: null };
    // 不鎖色彩：切換才寫得進 localStorage。
    free?: boolean;
    children?: React.ReactNode;
  } = {},
): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  await act(async () => {
    createTestRoot(host).render(
      <Providers {...(opts.free === true ? {} : { forceColorScheme: "light" as const })}>
        <Shell
          info={opts.info === undefined ? info : opts.info}
          route={opts.route ?? { page: "home" }}
          tasks={opts.tasks ?? []}
          {...(opts.poll === undefined ? {} : { poll: opts.poll })}
        >
          {opts.children ?? <p>內容</p>}
        </Shell>
      </Providers>,
    );
  });
  return host;
}

const bar = (host: HTMLElement): HTMLElement => host.querySelector<HTMLElement>("header.top-bar")!;
const part = (host: HTMLElement, k: string): HTMLElement => bar(host).querySelector<HTMLElement>(`[data-top="${k}"]`)!;
const navLinks = (host: HTMLElement): HTMLAnchorElement[] => [...bar(host).querySelectorAll<HTMLAnchorElement>('nav[aria-label="主導覽"] a')];
const btn = (host: HTMLElement, text: string): HTMLButtonElement[] =>
  [...host.querySelectorAll<HTMLButtonElement>("button")].filter((b) => b.textContent === text);

describe("2.1 頂端一條", () => {
  const routes: Route[] = [
    { page: "home" },
    { page: "done" },
    { page: "specs" },
    { page: "spec", name: "alpha" },
    { page: "task", number: 7, raw: "7" },
    { page: "task", number: null, raw: "abc" },
    { page: "decide", number: 7, raw: "7" },
    { page: "decide", number: null, raw: "" },
  ];

  it("任何路由下 DOM 裡都沒有 aside.shell-side，也沒有任何 aside 屬於外殼", async () => {
    stubFetch();
    for (const route of routes) {
      document.body.innerHTML = "";
      const host = await render({ route });
      expect(host.querySelector("aside.shell-side"), JSON.stringify(route)).toBeNull();
      expect(host.querySelector(".shell-side"), JSON.stringify(route)).toBeNull();
    }
  });

  it("頂端那一條的順序：標題、主導覽、repo 元件（憑證與更新時間在浮層，平常不畫）、派工、新任務、亮暗", async () => {
    stubFetch();
    const host = await render();
    const keys = [...bar(host).querySelectorAll<HTMLElement>("[data-top]")].map((e) => e.getAttribute("data-top"));
    expect(keys).toEqual(["title", "nav", "repo-slot", "repo", "dispatch", "new-task", "color", "bell"]);
    expect(part(host, "repo-slot").contains(part(host, "repo"))).toBe(true);
    expect(part(host, "color").querySelector('button[aria-label="色彩"]')).not.toBeNull();
    expect(part(host, "title").textContent).toContain("工廠控制台");
    expect(part(host, "repo").textContent).toBe("o/r");
    expect(btn(host, "派工")).toHaveLength(1);
    expect(btn(host, "新任務")).toHaveLength(1);
  });

  it("主導覽四格：產線、待決定、已完成、規格書，連到各自的頁", async () => {
    stubFetch();
    const host = await render({ tasks: [waiting(1)] });
    const links = navLinks(host);
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["#/", "#/decide/1", "#/done", "#/specs"]);
    expect(links.map((a) => a.querySelector(".nav-label")?.textContent ?? a.textContent)).toEqual(["產線", "待決定", "已完成", "規格書"]);
  });

  it("沒有任務在等：「待決定」連到 #/decide，而且沒有筆數標", async () => {
    stubFetch();
    const host = await render({ tasks: [] });
    const decide = navLinks(host)[1]!;
    expect(decide.getAttribute("href")).toBe("#/decide");
    expect(decide.querySelector(".nav-count")).toBeNull();
  });

  it("有任務在等：筆數是 waitingTasks 的筆數；100 筆寫 99+", async () => {
    stubFetch();
    let host = await render({ tasks: [waiting(1), waiting(2), waiting(3)] });
    expect(navLinks(host)[1]!.querySelector(".nav-count")!.textContent).toBe("3");
    document.body.innerHTML = "";
    host = await render({ tasks: Array.from({ length: 100 }, (_, i) => waiting(i + 1)) });
    expect(navLinks(host)[1]!.querySelector(".nav-count")!.textContent).toBe("99+");
  });

  it("主導覽「待決定」的筆數等於右欄「待決定」列出的筆數", async () => {
    stubFetch();
    const tasks = [waiting(1), waiting(2), waiting(3)];
    const host = await render({ tasks, children: <WaitingList tasks={tasks} now={info.now} /> });
    const col = host.querySelector(".waiting-col")!;
    expect(col.querySelector(".heading-title")!.textContent).toBe("待決定");
    expect(navLinks(host)[1]!.querySelector(".nav-count")!.textContent).toBe(String(col.querySelectorAll("[data-card]").length));
  });

  it("連到等最久的那一筆", async () => {
    stubFetch();
    const early = { ...waiting(9), place: { box: "審查關卡", state: "waiting", since: "2025-12-01T00:00:00Z" } } as unknown as Task;
    const host = await render({ tasks: [waiting(1), early] });
    expect(navLinks(host)[1]!.getAttribute("href")).toBe("#/decide/9");
  });

  it("aria-current：現在那一格有，任務詳細頁沒有任何一格有", async () => {
    stubFetch();
    const cur = (host: HTMLElement): string[] =>
      [...bar(host).querySelectorAll('nav[aria-label="主導覽"] [aria-current="page"]')].map((a) => a.getAttribute("href")!);
    const cases: [Route, string[]][] = [
      [{ page: "home" }, ["#/"]],
      [{ page: "done" }, ["#/done"]],
      [{ page: "specs" }, ["#/specs"]],
      [{ page: "spec", name: "a" }, ["#/specs"]],
      [{ page: "decide", number: 1, raw: "1" }, ["#/decide/1"]],
      [{ page: "task", number: 1, raw: "1" }, []],
    ];
    for (const [route, want] of cases) {
      document.body.innerHTML = "";
      const host = await render({ route, tasks: [waiting(1)] });
      expect(cur(host), JSON.stringify(route)).toEqual(want);
    }
  });

  it("點主導覽的連結只換 hash，不重新載入也不打 API", async () => {
    const f = stubFetch();
    const host = await render({ tasks: [waiting(1)] });
    f.mockClear();
    const link = navLinks(host)[2]!;
    const ev = new MouseEvent("click", { bubbles: true, cancelable: true });
    await act(async () => {
      link.dispatchEvent(ev);
    });
    // 沒有任何處理器擋住預設動作：瀏覽器照連結換 hash，不重新載入。
    expect(ev.defaultPrevented).toBe(false);
    expect(link.getAttribute("href")).toBe("#/done");
    expect(link.getAttribute("target")).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });

  it("沒有憑證：平常頂端沒有憑證文字，只有紅點；點開 repo 元件才看到「沒有憑證，按鈕不會送出」", async () => {
    stubFetch();
    let host = await render();
    expect(bar(host).textContent).not.toContain("按鈕不會送出");
    expect(part(host, "repo").querySelector(".repo-chip-dot")).not.toBeNull();
    await act(async () => part(host, "repo").click());
    expect(part(host, "credential").textContent).toBe("沒有憑證，按鈕不會送出");
    document.body.innerHTML = "";
    host = await render({ info: { ...info, has_credential: true } });
    expect(bar(host).textContent).not.toContain("有憑證，按鈕會送出");
    await act(async () => part(host, "repo").click());
    expect(part(host, "credential").textContent).toBe("有憑證，按鈕會送出");
    expect(host.textContent).not.toContain("沒有憑證");
  });

  it("首頁的更新時間（浮層裡）用 UpdatedAt（有重讀間隔）；其他頁寫「HH:MM 更新」，不寫每 N 秒重讀", async () => {
    stubFetch();
    let host = await render({ poll: { lastOk: "2026-01-01T03:20:30Z", intervalMs: 30000, stale: null } });
    expect(bar(host).textContent).not.toContain("更新");
    await act(async () => part(host, "repo").click());
    expect(part(host, "updated").textContent).toContain("03:20 UTC 更新 · 每 30 秒重讀");
    document.body.innerHTML = "";
    host = await render({ route: { page: "specs" } });
    await act(async () => part(host, "repo").click());
    expect(part(host, "updated").textContent).toBe("03:20 UTC 更新");
    document.body.innerHTML = "";
    host = await render({ route: { page: "done" } });
    await act(async () => part(host, "repo").click());
    expect(part(host, "updated").textContent).not.toContain("重讀");
  });

  it("讀取中（沒有 Console）：頂端照樣有，repo 元件與浮層欄位寫「還沒有資料」", async () => {
    stubFetch();
    const host = await render({ info: null });
    expect(bar(host)).not.toBeNull();
    expect(part(host, "repo").textContent).toBe("還沒有資料");
    await act(async () => part(host, "repo").click());
    expect(part(host, "updated").textContent).toBe("還沒有資料");
    expect(navLinks(host)).toHaveLength(4);
  });

  it("窄視窗換行：頂端與主導覽的樣式是 flex-wrap: wrap", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const css = readFileSync(join(import.meta.dirname, "..", "styles.css"), "utf8");
    for (const sel of ["top-bar", "main-nav"]) {
      const block = new RegExp(`\\.${sel}\\s*\\{[^}]*\\}`).exec(css)?.[0] ?? "";
      expect(block, sel).toContain("flex-wrap: wrap");
    }
    expect(css).not.toContain("shell-side");
  });

  it("樣式規則存在：固定一列高度、橘色圓角筆數標、現在這一頁字重加底線、靠右從跑派工開始", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const css = readFileSync(join(import.meta.dirname, "..", "styles.css"), "utf8");
    const rule = (sel: string): string => new RegExp(`${sel.replace(/[.[\]"=]/g, "\\$&")}\\s*\\{[^}]*\\}`).exec(css)?.[0] ?? "";
    expect(rule(".top-bar")).toMatch(/min-height:\s*56px/);
    expect(rule(".nav-count")).toMatch(/border-radius/);
    expect(rule(".nav-count")).toMatch(/--nav-pill/);
    expect(rule(".main-nav-item.current")).toMatch(/font-weight:\s*700/);
    expect(rule(".main-nav-item.current")).toMatch(/border-bottom-color/);
    expect(rule('.top-bar [data-top="dispatch"]')).toContain("margin-left: auto");
    expect(rule('.top-bar [data-top="color"]')).not.toContain("margin-left");
    expect(css).toMatch(/--nav-pill:/);
    expect(css).toMatch(/--nav-cur-fg:/);
  });
});

describe("2.2 亮暗切換", () => {
  it("切換是一顆 icon 按鈕，在鈴鐺前一格，展開後三個值", async () => {
    stubFetch();
    const host = await render();
    const controls = [...bar(host).querySelectorAll<HTMLElement>("a, button, input")];
    const last = controls.at(-2)!;
    expect(controls.at(-1)!.getAttribute("aria-label")).toBe("跳過的通知");
    expect(last.getAttribute("aria-label")).toBe("色彩");
    expect(last.closest("[data-top='color']")).not.toBeNull();
    expect(part(host, "color").querySelector("input, select")).toBeNull();
    await act(async () => last.click());
    const radios = [...part(host, "color").querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
    expect(radios.map((r) => r.getAttribute("aria-label"))).toEqual(["亮", "暗", "跟著系統"]);
  });

  it("選「暗」：localStorage 的色彩鍵改了，fetch 一次都沒被呼叫", async () => {
    const f = stubFetch();
    const host = await render({ free: true });
    await act(async () => {});
    f.mockClear();
    expect(window.localStorage.getItem(COLOR_SCHEME_KEY)).toBeNull();
    await act(async () => part(host, "color").querySelector<HTMLElement>('button[aria-label="色彩"]')!.click());
    await act(async () => part(host, "color").querySelector<HTMLElement>('[aria-label="暗"]')!.click());
    expect(window.localStorage.getItem(COLOR_SCHEME_KEY)).toBe("dark");
    expect(f).not.toHaveBeenCalled();
  });
});

describe("鈴鐺（bell-skipped 3.2）", () => {
  it("沒給 skipped 也畫鈴鐺，是頂端最右一格，在色彩之後；下拉寫「沒有跳過的通知」", async () => {
    stubFetch();
    const host = await render();
    const keys = [...bar(host).querySelectorAll<HTMLElement>("[data-top]")].map((e) => e.getAttribute("data-top"));
    expect(keys.at(-1)).toBe("bell");
    expect(part(host, "color").compareDocumentPosition(part(host, "bell")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await act(async () => part(host, "bell").querySelector<HTMLElement>('button[aria-label="跳過的通知"]')!.click());
    expect(part(host, "bell").textContent).toContain("沒有跳過的通知");
  });

  it("讀取中的頁面（沒有 Console）也有鈴鐺", async () => {
    stubFetch();
    const host = await render({ info: null });
    expect(part(host, "bell").querySelector('button[aria-label="跳過的通知"]')).not.toBeNull();
  });
});

describe("2.3 面板：新任務與派工結果", () => {
  it("新任務與派工在整個畫面各只出現一次，而且都在頂端那一條", async () => {
    stubFetch();
    const host = await render({ route: { page: "home" } });
    for (const t of ["派工", "新任務"]) {
      const all = btn(host, t);
      expect(all, t).toHaveLength(1);
      expect(bar(host).contains(all[0]!), t).toBe(true);
    }
    expect(host.querySelector("main [aria-label='新任務']")).toBeNull();
    expect(host.querySelector("main [aria-label='派工']")).toBeNull();
  });

  it("按「新任務」：頂端下面出現表單，按鈕 aria-expanded 是 true；再按「派工」表單收起", async () => {
    stubFetch();
    const host = await render();
    const newTask = btn(host, "新任務")[0]!;
    const dispatch = btn(host, "派工")[0]!;
    expect(newTask.getAttribute("aria-expanded")).toBe("false");
    expect(host.querySelector(".new-task")).toBeNull();
    await act(async () => newTask.click());
    const form = host.querySelector<HTMLElement>(".new-task")!;
    expect(form).not.toBeNull();
    expect(newTask.getAttribute("aria-expanded")).toBe("true");
    expect(bar(host).contains(form)).toBe(false);
    expect(bar(host).compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(form.compareDocumentPosition(host.querySelector("main")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await act(async () => dispatch.click());
    expect(host.querySelector(".new-task")).toBeNull();
    expect(newTask.getAttribute("aria-expanded")).toBe("false");
    expect(dispatch.getAttribute("aria-expanded")).toBe("true");
  });

  it("再按同一顆收起來", async () => {
    stubFetch();
    const host = await render();
    const newTask = btn(host, "新任務")[0]!;
    await act(async () => newTask.click());
    await act(async () => newTask.click());
    expect(host.querySelector(".new-task")).toBeNull();
    expect(newTask.getAttribute("aria-expanded")).toBe("false");
  });

  it("送出表單的請求內容與改版前相同：POST /api/tasks，{title, body}", async () => {
    const f = stubFetch();
    const host = await render();
    await act(async () => btn(host, "新任務")[0]!.click());
    const title = host.querySelector<HTMLInputElement>(".new-task input")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(title, "新標題");
      title.dispatchEvent(new Event("input", { bubbles: true }));
    });
    f.mockClear();
    await act(async () => {
      host.querySelector<HTMLFormElement>(".new-task form")!.requestSubmit();
    });
    const call = f.mock.calls.find((c) => c[0] === "/api/tasks")!;
    expect(call).toBeDefined();
    const init = call[1] as RequestInit;
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({ title: "新標題", body: "" });
  });

  it("按「派工」：POST /api/dispatch/run，body 是 {}，結果出現在面板", async () => {
    const f = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/dispatch/run") return new Response(JSON.stringify({ ok: true }));
      if (url === "/api/dispatch" && init === undefined)
        return new Response(JSON.stringify({ running: false, jobs: [{ issue: 5, label: "fac-ready", skill: "fac-implement" }], others: [], stderr: "" }));
      return new Response("nope", { status: 500 });
    });
    vi.stubGlobal("fetch", f);
    const host = await render();
    await act(async () => {});
    f.mockClear();
    await act(async () => btn(host, "派工")[0]!.click());
    const call = f.mock.calls.find((c) => c[0] === "/api/dispatch/run")!;
    expect(call).toBeDefined();
    expect((call[1] as RequestInit).method).toBe("POST");
    expect(JSON.parse((call[1] as RequestInit).body as string)).toEqual({});
    const panel = host.querySelector<HTMLElement>(".top-panel")!;
    expect(panel.textContent!.replace(/\s+/g, " ")).toContain("#5 fac-ready fac-implement");
    expect(panel.querySelector("svg.tabler-icon-arrow-right")).not.toBeNull();
    expect(bar(host).contains(panel)).toBe(false);
  });
});

describe("--top-bar-h（overlay-float 2.2）", () => {
  type Cb = (e: { target: Element }[]) => void;
  let cbs: Cb[] = [];
  let disconnect = vi.fn();
  function stubRO(): void {
    cbs = [];
    disconnect = vi.fn();
    const d = disconnect;
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(cb: Cb) {
          cbs.push(cb);
        }
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {
          d();
        }
      },
    );
  }
  const h = (): string => document.documentElement.style.getPropertyValue("--top-bar-h");

  it("高度 80 之後是 80px，變 120 之後是 120px；卸載時 disconnect", async () => {
    stubFetch();
    stubRO();
    const host = await render();
    const header = host.querySelector<HTMLElement>("header.top-bar")!;
    const set = (n: number): void => {
      Object.defineProperty(header, "offsetHeight", { configurable: true, value: n });
      for (const cb of cbs) cb([{ target: header }]);
    };
    await act(async () => set(80));
    expect(h()).toBe("80px");
    await act(async () => set(120));
    expect(h()).toBe("120px");
    expect(disconnect).not.toHaveBeenCalled();
    cleanupTestRoots();
    expect(disconnect).toHaveBeenCalled();
  });

  it("沒有 ResizeObserver 不丟錯", async () => {
    stubFetch();
    vi.stubGlobal("ResizeObserver", undefined);
    const host = await render();
    expect(host.querySelector("header.top-bar")).not.toBeNull();
  });
});
