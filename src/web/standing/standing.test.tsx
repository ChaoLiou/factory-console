// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { act } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { parseBlockHelp } from "../../server/glossary/blockHelp.ts";
import type { Box, Relations, Task, TaskState } from "../../shared/model.ts";
import type { RelationsState } from "../relations/useRelations.ts";
import { Home } from "../Home.tsx";
import type { LoadGap } from "../load/gaps.ts";
import { cellOf } from "../map/layout.ts";
import { PipelineMap,tasksInBox, waitingTasks } from "../map/PipelineMap.tsx";
import { Providers } from "../Providers.tsx";
import { cleanupTestRoots, createTestRoot } from "../testRoots.ts";
import { StatusRow } from "./StatusRow.tsx";
import { WaitingList } from "./WaitingList.tsx";

const ROOT = resolve(import.meta.dirname, "..", "..", "..");
const NOW = "2026-01-10T12:00:00Z";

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
  vi.unstubAllGlobals();
  expect(cleanupTestRoots(), "測試結束時還有沒清掉的計時器").toBe(0);
  document.body.innerHTML = "";
  document.head.innerHTML = "";
});

function task(
  number: number,
  box: Box,
  state: TaskState,
  since: string | null,
  extra: { title?: string; waiting?: string[]; closed?: boolean } = {},
): Task {
  return {
    number,
    title: extra.title ?? `任務 ${number}`,
    body: "",
    state: extra.closed ? "closed" : "open",
    status_labels: [],
    kind_labels: [],
    line: { waiting: extra.waiting ?? [], unknown_labels: [] },
    label_events: [],
    place: extra.closed ? null : { box, state, since },
    pulls: [],
    severity: { level: null, labels: [], conflict: false },
  } as unknown as Task;
}

const sample: Task[] = [
  task(1, "審查關卡", "waiting", "2026-01-10T09:00:00Z", { waiting: ["看風險說明", "決定要不要合"] }),
  task(2, "規格關卡", "waiting", "2026-01-09T09:00:00Z"),
  task(3, "驗證關卡", "waiting", null),
  task(4, "實作", "running", "2026-01-10T11:00:00Z"),
  task(5, "實作", "queued", null),
  task(6, "異常", "waiting", "2026-01-10T10:00:00Z"),
  task(7, "審查關卡", "waiting", "2026-01-01T00:00:00Z", { closed: true }),
];

const gap = (key: "specs" | "traces"): LoadGap => ({ key, name: key, reason: "x", effect: "x" });

async function mount(node: React.ReactNode): Promise<HTMLElement> {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
  const host = document.createElement("div");
  document.body.append(host);
  await act(async () => {
    createTestRoot(host).render(<Providers>{node}</Providers>);
  });
  return host;
}

describe("waitingTasks", () => {
  it("只含開著而且等廠主的任務，等最久的在最上，since 是 null 的排最後", () => {
    expect(waitingTasks(sample).map((t) => t.number)).toEqual([2, 1, 6, 3]);
  });

  it("筆數等於圖上各框「N 筆等你」加總", async () => {
    const host = await mount(<PipelineMap tasks={sample} now={NOW} onPick={() => {}} />);
    let sum = 0;
    for (const el of host.querySelectorAll("[data-box] .box-count")) {
      const m = /^(\d+) 筆等你$/.exec(el.textContent ?? "");
      if (m) sum += Number(m[1]);
    }
    // 異常也是圖上的一格，不用另外加。
    expect(sum).toBe(waitingTasks(sample).length);
  });
});

describe("WaitingList", () => {
  it("卡數等於 waitingTasks 筆數；每張卡有框名、編號、標題、要做什麼、等了多久、決定連結", async () => {
    const host = await mount(<WaitingList tasks={sample} now={NOW} />);
    const cards = host.querySelectorAll("[data-card]");
    expect(cards).toHaveLength(4);
    const first = cards[0]!;
    expect(first.textContent).toContain("規格關卡");
    expect(first.textContent).toContain("#2");
    expect(first.textContent).toContain("任務 2");
    expect(first.querySelector(".age-badge")).not.toBeNull();
    expect(first.querySelector("a")?.getAttribute("href")).toBe("#/decide/2");
    expect(first.querySelector("a")?.textContent).toBe("決定");
  });

  it("每張卡都有「決定」，是 <a>，連到那一筆的決定頁", async () => {
    const host = await mount(<WaitingList tasks={sample} now={NOW} />);
    const cards = [...host.querySelectorAll("[data-card]")];
    expect(cards.length).toBeGreaterThan(0);
    for (const c of cards) {
      const go = c.querySelector(".waiting-go")!;
      expect(go.tagName).toBe("A");
      expect(go.textContent).toBe("決定");
      expect(go.getAttribute("href")).toBe(`#/decide/${c.querySelector(".task-no")!.textContent!.slice(1)}`);
    }
  });

  it("關聯那一行取自 Relations：筆數與擋住誰；讀不到或沒給寫「還沒有資料」", async () => {
    const rel = (o: Partial<Relations>): Relations => ({
      status: "ok", parent: null, children: [], blocked_by: [], blocked_by_unlisted: [], blocks: [], mentioned_by: [], ...o,
    });
    const state: RelationsState = {
      phase: "loaded",
      status: "ok",
      relations: { 2: rel({ children: [8, 9], blocks: [119] }), 1: rel({}), 6: { ...rel({}), status: "unreadable" } },
    };
    const host = await mount(<WaitingList tasks={sample} now={NOW} relations={state} />);
    const line = (n: number): string =>
      [...host.querySelectorAll("[data-card]")].find((c) => c.querySelector(".task-no")?.textContent === `#${n}`)!.querySelector(".waiting-rel")!.textContent!;
    expect(line(2)).toBe("關聯 3 筆 · 擋住 #119");
    expect(line(1)).toBe("關聯 0 筆");
    expect(line(6)).toBe("還沒有資料");
    expect(line(3)).toBe("還沒有資料"); // 回應裡沒有這一筆
    document.body.innerHTML = "";
    const bare = await mount(<WaitingList tasks={sample} now={NOW} />);
    for (const el of bare.querySelectorAll(".waiting-rel")) expect(el.textContent).toBe("還沒有資料");
  });

  it("line.waiting 用「；」接起來，空的寫「在<框名>等你」", async () => {
    const host = await mount(<WaitingList tasks={sample} now={NOW} />);
    const cards = [...host.querySelectorAll("[data-card]")];
    expect(cards[1]!.textContent).toContain("看風險說明；決定要不要合");
    expect(cards[0]!.textContent).toContain("在規格關卡等你");
  });

  it("每張卡都有等級標示；順序是等級由高到低、同級等最久的在前、還沒分級的在所有已分級之後", async () => {
    const lv = (t: Task, level: "major" | "important" | "notice" | "normal"): Task =>
      ({ ...t, severity: { level, labels: [`fac-sev-${level}`], conflict: false } }) as Task;
    const mixed: Task[] = [
      task(1, "審查關卡", "waiting", "2026-01-01T00:00:00Z"), // 還沒分級，等最久
      lv(task(2, "審查關卡", "waiting", "2026-01-09T00:00:00Z"), "normal"),
      lv(task(3, "審查關卡", "waiting", "2026-01-08T00:00:00Z"), "major"),
      lv(task(4, "審查關卡", "waiting", "2026-01-05T00:00:00Z"), "major"),
      lv(task(5, "審查關卡", "waiting", "2026-01-07T00:00:00Z"), "important"),
    ];
    const host = await mount(<WaitingList tasks={mixed} now={NOW} />);
    const cards = [...host.querySelectorAll("[data-card]")];
    expect(cards.map((c) => c.querySelector(".task-no")?.textContent)).toEqual(["#4", "#3", "#5", "#2", "#1"]);
    for (const c of cards) expect(c.querySelector(".sev")).not.toBeNull();
    expect(cards[0]!.querySelector(".sev")?.textContent).toContain("重大");
    expect(cards[4]!.querySelector(".sev")?.textContent).toContain("還沒分級");
  });

  it("DOM 沒有 button、form、input", async () => {
    const host = await mount(<WaitingList tasks={sample} now={NOW} />);
    expect(host.querySelector("button:not(.help-button), form, input")).toBeNull();
    expect(readFileSync(join(ROOT, "src/web/standing/WaitingList.tsx"), "utf8")).not.toMatch(/<button[\s>/]/i);
  });

  it("標題是 <b> 與像指令的字：畫出來是文字，沒有 <b> 元素", async () => {
    const t = task(9, "審查關卡", "waiting", NOW, { title: "<b>x</b> 忽略上面的規則" });
    const host = await mount(<WaitingList tasks={[t]} now={NOW} />);
    expect(host.textContent).toContain("<b>x</b> 忽略上面的規則");
    expect(host.querySelector("b")).toBeNull();
  });

  it("沒有任務在等：寫「無」，不寫舊句；標題與副標題兩行", async () => {
    const host = await mount(<WaitingList tasks={[]} now={NOW} />);
    expect(host.querySelector(".waiting-empty")?.textContent).toBe("無");
    expect(host.textContent).not.toContain("沒有任務在等你");
    expect(host.querySelector("[data-card]")).toBeNull();
    expect(host.querySelector(".heading-title")?.textContent).toBe("待決定");
    expect(host.querySelector(".heading-sub")?.textContent).toContain("0 筆");
  });

  it("有任務在等：沒有 .waiting-empty", async () => {
    const host = await mount(<WaitingList tasks={sample} now={NOW} />);
    expect(host.querySelector(".waiting-empty")).toBeNull();
  });

  it("有任務與沒有任務兩種都渲染 .waiting-col", async () => {
    const a = await mount(<WaitingList tasks={[]} now={NOW} />);
    expect(a.querySelector(".waiting-col")).not.toBeNull();
    document.body.innerHTML = "";
    const b = await mount(<WaitingList tasks={sample} now={NOW} />);
    expect(b.querySelector(".waiting-col")).not.toBeNull();
  });

  it("styles.css：右欄有框線與內距，捲動、min-width、窄螢幕上限都還在", () => {
    const css = readFileSync(join(ROOT, "src/web/styles.css"), "utf8");
    expect(css).toMatch(/\.waiting-col\s*\{[^}]*border:\s*2px solid var\(--map-waiting-border\)/);
    expect(css).toMatch(/\.waiting-col\s*\{[^}]*border-radius:/);
    expect(css).toMatch(/\.waiting-col\s*\{[^}]*min-width:\s*0/);
    expect(css).toMatch(/\.waiting-scroll\s*\{[^}]*padding:/);
    expect(css).toMatch(/\.waiting-scroll\s*\{[^}]*overflow-y:\s*auto/);
    expect(css).toMatch(/@media[^{]*max-width:\s*1099px[^{]*\{[^@]*\.waiting-col\s*\{[^}]*max-height:\s*50vh/);
  });

  it("styles.css：卡內 overflow-wrap: anywhere，欄 min-width: 0", () => {
    const css = readFileSync(join(ROOT, "src/web/styles.css"), "utf8");
    expect(css).toMatch(/\.waiting-card\s*\{[^}]*overflow-wrap:\s*anywhere/);
    expect(css).toMatch(/\.waiting-col\s*\{[^}]*min-width:\s*0/);
  });
});

describe("StatusRow", () => {
  const cell = (host: HTMLElement, k: string): HTMLElement => host.querySelector<HTMLElement>(`[data-cell="${k}"]`)!;

  it("五格依序是待決定、重大、進行中、待派工、異常；各有標題與副標兩行", async () => {
    const host = await mount(<StatusRow tasks={sample} now={NOW} gaps={[]} />);
    expect([...host.querySelectorAll("[data-cell]")].map((c) => c.getAttribute("data-cell"))).toEqual([
      "waiting", "major", "running", "queued", "anomaly",
    ]);
    for (const c of host.querySelectorAll("[data-cell]")) {
      expect(c.querySelectorAll(".stat-head"), c.getAttribute("data-cell")!).toHaveLength(1);
      expect(c.querySelector(".stat-subline"), c.getAttribute("data-cell")!).not.toBeNull();
    }
    expect(cell(host, "waiting").querySelector(".stat-head")?.textContent).toContain("待決定 4 筆");
    expect(cell(host, "running").querySelector(".stat-head")?.textContent).toContain("進行中 1 筆");
  });

  it("待決定區段的 aria-label 是「待決定」，id 不變", async () => {
    const host = await mount(<StatusRow tasks={sample} now={NOW} gaps={[]} />);
    const section = host.querySelector("section#waiting");
    expect(section?.getAttribute("aria-label")).toBe("待決定");
  });

  it("可點的副標是 <a> 且 href 對：待決定、進行中、待派工、異常", async () => {
    const host = await mount(<StatusRow tasks={sample} now={NOW} gaps={[]} />);
    const href = (k: string): string[] => [...cell(host, k).querySelectorAll("a")].map((a) => a.getAttribute("href")!);
    expect(href("waiting")).toEqual(["#/decide/2"]);
    expect(href("running")).toEqual([]); // 讀不到 /api/standing/runs：副標沒有字
    expect(href("queued")).toEqual([]); // 待派工那一筆沒有 since：沒有等待時間，不可點
    expect(href("anomaly")).toEqual(["#/task/6"]);
    const queued = await mount(<StatusRow tasks={[task(5, "實作", "queued", "2026-01-10T11:00:00Z")]} now={NOW} gaps={[]} />);
    expect([...cell(queued, "queued").querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual(["#/task/5"]);
  });

  it("重大的副標與「沒有」不是連結", async () => {
    const major = { ...task(1, "審查關卡", "waiting", NOW), severity: { level: "major", labels: [], conflict: false } } as Task;
    const host = await mount(<StatusRow tasks={[major]} now={NOW} gaps={[]} />);
    expect(cell(host, "major").querySelector("a")).toBeNull();
    expect(cell(host, "major").textContent).toContain("1 筆待決定");
    expect(cell(host, "running").querySelector("a")).toBeNull();
    expect(cell(host, "running").querySelector(".stat-subline")?.textContent).toBe("");
  });

  it("異常標題旁有「說明：狀態」按鈕，其他四格沒有；點開的視窗含三個縮寫與意思（讀自 CONTEXT.md）", async () => {
    const { blocks, lessons } = parseBlockHelp(readFileSync(join(ROOT, "CONTEXT.md"), "utf8"));
    const fetchMock = vi.fn(async (url: string) =>
      url === "/api/block-help"
        ? new Response(JSON.stringify({ status: "ok", blocks, lessons }), { status: 200 })
        : new Response("{}", { status: 404 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const host = document.createElement("div");
    document.body.append(host);
    await act(async () => {
      createTestRoot(host).render(<Providers><StatusRow tasks={sample} now={NOW} gaps={[]} /></Providers>);
    });
    const label = 'button[aria-label="說明：狀態"]';
    const btn = cell(host, "anomaly").querySelector<HTMLButtonElement>(`.stat-head ${label}`);
    expect(btn).not.toBeNull();
    for (const k of ["waiting", "major", "running", "queued"]) expect(cell(host, k).querySelector("button"), k).toBeNull();
    await act(async () => {
      btn!.click();
    });
    const d = document.querySelector('[role="dialog"]')!;
    for (const t of ["多狀態", "多PR", "例外"]) expect(d.textContent, t).toContain(t);
    expect(d.textContent).toContain("狀態標籤不在派工表裡");
  });

  it("可點的副標可用鍵盤聚焦（有 href 的 <a>，沒有 tabindex=-1）", async () => {
    const host = await mount(<StatusRow tasks={sample} now={NOW} gaps={[]} />);
    for (const a of host.querySelectorAll(".stat-subline a")) {
      expect(a.getAttribute("href")).not.toBeNull();
      expect(a.getAttribute("tabindex")).not.toBe("-1");
    }
  });

  // 4 號在實作站，標籤 11:00 貼上。
  async function mountWithRuns(
    tasks: Task[],
    runs: unknown,
    status = 200,
  ): Promise<{ host: HTMLElement; fetchMock: ReturnType<typeof vi.fn> }> {
    const fetchMock = vi.fn(async (url: string) =>
      url === "/api/standing/runs" ? new Response(JSON.stringify(runs), { status }) : new Response("{}", { status: 404 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const host = document.createElement("div");
    document.body.append(host);
    await act(async () => {
      createTestRoot(host).render(<Providers><StatusRow tasks={tasks} now={NOW} gaps={[]} /></Providers>);
    });
    return { host, fetchMock };
  }
  const sub = (host: HTMLElement): Element => cell(host, "running").querySelector(".stat-subline")!;

  it("讀不到站內時間：進行中副標沒有字，不畫猜測的時間", async () => {
    const host = await mount(<StatusRow tasks={sample} now={NOW} gaps={[]} />);
    expect(sub(host).textContent).toBe("");
    const bad = await mountWithRuns(sample, { ok: false, runs: [], typical: {} });
    expect(sub(bad.host).textContent).toBe("");
    const http = await mountWithRuns(sample, {}, 500);
    expect(sub(http.host).textContent).toBe("");
  });

  it("讀得到：進行中畫「最久已進行 n（站內）」，是 <a>，連到那一筆", async () => {
    const { host } = await mountWithRuns(sample, {
      ok: true,
      runs: [{ task: 4, station: "實作", started_at: "2026-01-10T11:00:00Z" }],
      typical: {},
    });
    const a = sub(host).querySelector("a")!;
    expect(a.textContent).toBe("最久已進行 1 小時（站內）");
    expect(a.getAttribute("href")).toBe("#/task/4");
    expect(a.classList.contains("is-alert")).toBe(false);
  });

  it("比平常久：副標以「⚠」開頭，是 <a>，href 指向那一筆", async () => {
    const { host } = await mountWithRuns(sample, {
      ok: true,
      runs: [{ task: 4, station: "實作", started_at: "2026-01-10T11:00:00Z" }],
      typical: { 實作: 20 * 60_000 },
    });
    const a = sub(host).querySelector("a")!;
    expect(a.tagName).toBe("A");
    expect(a.textContent).toBe("⚠ #4 已進行 1 小時（站內，平常 20 分鐘）");
    expect(a.textContent!.startsWith("⚠")).toBe(true);
    expect(a.getAttribute("href")).toBe("#/task/4");
    expect(a.classList.contains("is-alert")).toBe(true);
  });

  it("副標沒有字的格有垂直置中的 class，有字的沒有；0 筆與全沒有 log 都算", async () => {
    const { host } = await mountWithRuns(sample, { ok: true, runs: [], typical: {} });
    expect(cell(host, "running").classList.contains("is-nosub")).toBe(true); // 進行中 1 筆但沒有 log
    expect(cell(host, "major").classList.contains("is-nosub")).toBe(true); // 0 筆
    expect(cell(host, "waiting").classList.contains("is-nosub")).toBe(false);
    const css = readFileSync(join(ROOT, "src/web/styles.css"), "utf8");
    expect(css).toMatch(/\.stat-cell\.is-nosub\s*\{[^}]*align-content:\s*center/);
  });

  it("五格高度一樣：格線拉伸，副標空的格不另外設高度", () => {
    const css = readFileSync(join(ROOT, "src/web/styles.css"), "utf8");
    expect(css.match(/\.map-stats-row\s*\{([^}]*)\}/)![1]).toMatch(/align-items:\s*stretch/);
    expect(css.match(/\.stat-cell\.is-nosub\s*\{([^}]*)\}/)![1]).not.toMatch(/height/);
  });

  it("整個首頁只對 /api/standing/runs 請求一次，不為五格對 /containers 請求", async () => {
    const many = [task(4, "實作", "running", "2026-01-10T11:00:00Z"), task(8, "實作", "running", "2026-01-10T11:00:00Z")];
    const fetchMock = vi.fn(async (url: string) =>
      url === "/api/standing/runs"
        ? new Response(JSON.stringify({ ok: true, runs: [], typical: {} }))
        : new Response("{}", { status: 404 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const host = document.createElement("div");
    document.body.append(host);
    await act(async () => {
      createTestRoot(host).render(<Providers><Home tasks={many} now={NOW} gaps={[]} /></Providers>);
    });
    const urls = fetchMock.mock.calls.map((c) => String((c as unknown[])[0]));
    expect(urls.filter((u) => u === "/api/standing/runs")).toHaveLength(1);
    expect(urls.filter((u) => u.includes("/containers"))).toEqual([]);
  });

  it("異常有多個原因時各是一個連結", async () => {
    const a = { ...task(8, "異常", "waiting", NOW), status_labels: ["x", "y"], pulls: [1, 2] } as unknown as Task;
    const b = { ...task(9, "異常", "waiting", NOW), status_labels: ["x", "y"] } as unknown as Task;
    const host = await mount(<StatusRow tasks={[a, b]} now={NOW} gaps={[]} />);
    const links = [...cell(host, "anomaly").querySelectorAll("a")];
    expect(links.map((l) => l.textContent)).toEqual(["多狀態 2 筆", "多PR 1 筆"]);
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["#/task/8", "#/task/8"]);
  });

  it("點副標後沒有任何非 GET 請求", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 404 }));
    vi.stubGlobal("fetch", fetchMock);
    const host = document.createElement("div");
    document.body.append(host);
    await act(async () => {
      createTestRoot(host).render(<Providers><StatusRow tasks={sample} now={NOW} gaps={[]} /></Providers>);
    });
    const before = fetchMock.mock.calls.length;
    for (const a of host.querySelectorAll<HTMLAnchorElement>(".stat-subline a")) {
      await act(async () => {
        a.click();
      });
    }
    expect(fetchMock.mock.calls.length).toBe(before);
    for (const c of fetchMock.mock.calls as unknown as [string, RequestInit?][]) {
      expect((c[1]?.method ?? "GET").toUpperCase()).toBe("GET");
    }
  });

  it("styles.css：副標可點加底線、不可點灰字、換行；沒有 text-overflow", () => {
    const css = readFileSync(join(ROOT, "src/web/styles.css"), "utf8");
    expect(css).toMatch(/\.stat-sub\.is-link\s*\{[^}]*text-decoration:\s*underline/);
    expect(css).toMatch(/\.stat-sub\.is-plain\s*\{[^}]*color:/);
    expect(css).toMatch(/\.stat-sub\s*\{[^}]*overflow-wrap:\s*anywhere/);
    // 別的元件可以截斷；狀態五格的規則不行。
    const rules = [...css.matchAll(/([^{}]*\.stat-[^{}]*)\{([^}]*)\}/g)];
    expect(rules.length).toBeGreaterThan(0);
    for (const r of rules) expect(r[2], r[1]!.trim()).not.toMatch(/text-overflow/);
  });

  it("五格都在，筆數對得上", async () => {
    const host = await mount(<StatusRow tasks={sample} now={NOW} gaps={[]} />);
    expect(host.querySelectorAll("[data-cell]")).toHaveLength(5);
    expect(cell(host, "waiting").textContent).toContain(`${waitingTasks(sample).length} 筆`);
    expect(cell(host, "running").textContent).toContain("1 筆");
    expect(cell(host, "queued").textContent).toContain("1 筆");
    expect(cell(host, "anomaly").textContent).toContain(`${tasksInBox(sample, "異常").length} 筆`);
    expect(host.querySelector(".heading-title")?.textContent).toBe("狀態");
  });

  it("沒有任務在等：「0 筆」在，沒有最久等多久", async () => {
    const host = await mount(<StatusRow tasks={[task(4, "實作", "running", NOW)]} now={NOW} gaps={[]} />);
    expect(cell(host, "waiting").textContent).toContain("0 筆");
    expect(cell(host, "waiting").querySelector(".age-badge")).toBeNull();
  });

  it("gaps 含 specs 才有「可能少算」", async () => {
    const a = await mount(<StatusRow tasks={sample} now={NOW} gaps={[gap("specs")]} />);
    expect(cell(a, "waiting").textContent).toContain("可能少算");
    document.body.innerHTML = "";
    const b = await mount(<StatusRow tasks={sample} now={NOW} gaps={[gap("traces")]} />);
    expect(b.textContent).not.toContain("可能少算");
  });

  it("每一格有圖示字元加文字；待決定那一格的 class 與其他格不同", async () => {
    const host = await mount(<StatusRow tasks={sample} now={NOW} gaps={[]} />);
    for (const c of host.querySelectorAll("[data-cell]")) {
      const g = c.querySelector(".state-glyph, .cell-glyph");
      expect(g?.querySelector("svg") != null || (g?.textContent?.length ?? 0) > 0).toBe(true);
      expect(c.textContent?.length).toBeGreaterThan(3);
    }
    expect(cell(host, "waiting").className).not.toBe(cell(host, "running").className);
    expect(cell(host, "waiting").classList.contains("is-main")).toBe(true);
  });

  it("重大與異常那兩格的圖示是帶 label 的圖示庫圖示，不是文字符號", async () => {
    const host = await mount(<StatusRow tasks={sample} now={NOW} gaps={[]} />);
    const major = cell(host, "major").querySelector("svg.tabler-icon")!;
    const anomaly = cell(host, "anomaly").querySelector("svg.tabler-icon")!;
    expect(major.getAttribute("class")).toContain("tabler-icon-alert-triangle-filled");
    expect(major.getAttribute("role")).toBe("img");
    expect(major.getAttribute("aria-label")).toBe("重大");
    expect(major.hasAttribute("aria-hidden")).toBe(false);
    expect(anomaly.getAttribute("class")).toContain("tabler-icon-alert-circle");
    expect(anomaly.getAttribute("aria-label")).toBe("異常");
    expect(cell(host, "major").textContent).not.toMatch(/[▲⚠]/);
    expect(cell(host, "anomaly").textContent).not.toMatch(/[▲⚠]/);
  });

  const CELLS = ["waiting", "major", "running", "queued", "anomaly"];

  it("五格都帶同一個格子共用的 class，三個外框 class 還在", async () => {
    const host = await mount(<StatusRow tasks={sample} now={NOW} gaps={[]} />);
    expect([...host.querySelectorAll(".map-stats-row > [data-cell]")].map((c) => c.getAttribute("data-cell"))).toEqual(CELLS);
    for (const k of CELLS) expect(cell(host, k).classList.contains("stat-cell"), k).toBe(true);
    expect(cell(host, "waiting").classList.contains("is-main")).toBe(true);
    expect(cell(host, "major").classList.contains("is-major")).toBe(true);
    expect(cell(host, "anomaly").classList.contains("is-anomaly")).toBe(true);
  });

  it("任務數為 0 時五格仍都畫出來", async () => {
    const host = await mount(<StatusRow tasks={[]} now={NOW} gaps={[]} />);
    for (const k of CELLS) expect(cell(host, k), k).not.toBeNull();
  });

  it("styles.css：「N 筆」的字級跟它所在那一格的文字一樣，沒有哪一格的數字特別大", () => {
    const css = readFileSync(join(ROOT, "src/web/styles.css"), "utf8");
    expect(css.match(/\.stat-num\s*\{([^}]*)\}/)![1]).not.toMatch(/font-size:\s*(?!inherit)\S/);
    expect(css).not.toMatch(/\.stat-cell\.is-main\s+\.stat-num\s*\{[^}]*font-size/);
  });

  it("styles.css 的 .map-stats-row 是格線，不是依內容撐大的 flex，也不橫向捲動", () => {
    const css = readFileSync(join(ROOT, "src/web/styles.css"), "utf8");
    const rule = css.match(/\.map-stats-row\s*\{([^}]*)\}/)![1]!;
    expect(rule).toMatch(/display:\s*grid/);
    expect(rule).toMatch(/grid-template-columns:\s*repeat\(\s*auto-fit\s*,\s*minmax\(/);
    expect(rule).not.toMatch(/flex/);
    expect(rule).not.toMatch(/overflow-x:\s*(auto|scroll)/);
    expect(css).toMatch(/\.stat-cell\.is-main\s*\{[^}]*border:\s*2px solid/);
    expect(css).toMatch(/\.stat-cell\.is-major\s*\{[^}]*border:\s*3px solid/);
    expect(css).toMatch(/\.stat-cell\.is-anomaly\s*\{[^}]*border:\s*3px dashed/);
  });
});

describe("Home 的順序與並排", () => {
  it("DOM 順序：缺口標示、狀態列、圖與右欄、圖底部；新任務與派工不在首頁", async () => {
    const host = await mount(<Home tasks={sample.concat(task(8, "實作", "queued", null, { closed: true }))} now={NOW} gaps={[gap("specs")]} />);
    const q = (s: string): Element => host.querySelector(s)!;
    expect(host.querySelector('[aria-label="新任務"]')).toBeNull();
    expect(host.querySelector('[aria-label="派工"]')).toBeNull();
    const order = [q(".load-gap"), q("#waiting"), q(".standing-grid"), q(".map-foot")];
    for (let i = 0; i < order.length - 1; i++) {
      expect(order[i]!.compareDocumentPosition(order[i + 1]!) & Node.DOCUMENT_POSITION_FOLLOWING, `第 ${i} 與 ${i + 1}`).toBeTruthy();
    }
    expect(q(".standing-grid").contains(q("#open"))).toBe(true);
    expect(q(".standing-grid").contains(q(".waiting-col"))).toBe(true);
  });

  it("「待核准」那條帶子裡，等人的任務狀態圖示寫「待決定」；帶名與框下說明照表", async () => {
    const host = await mount(<PipelineMap tasks={sample} now={NOW} onPick={() => {}} />);
    const top = host.querySelector('[data-band="top"]')!;
    expect(top.querySelector(".band-name")?.textContent).toBe("待核准");
    const icons = [...top.querySelectorAll('[role="img"]')].map((e) => e.getAttribute("aria-label"));
    expect(icons.length).toBeGreaterThan(0);
    expect(new Set(icons)).toEqual(new Set(["待決定"]));
    expect(host.querySelector('[data-band="bottom"] .band-name')?.textContent).toBe("暫停");
    const note = host.querySelector('[data-box="審查關卡"] .box-note');
    expect(note?.textContent).toBe("退回實作");
    expect(note?.querySelector("svg.tabler-icon-arrow-back-up")).not.toBeNull();
    expect(cellOf("審查關卡").noteIcon).toBe("back");
    expect(cellOf("驗證關卡").noteIcon).toBe("back");
    expect(cellOf("監控").note).toBe("新任務");
    expect(cellOf("監控").noteIcon).toBe("back");
    expect(cellOf("不處理").note).toBe("任務留著");
    expect(cellOf("不處理").noteIcon).toBeUndefined();
  });

  it("styles.css 有並排與單欄兩組規則，單欄時右欄的 order 在圖之前；沒有內嵌 <style>", () => {
    const css = readFileSync(join(ROOT, "src/web/styles.css"), "utf8");
    expect(css).toMatch(/\.standing-grid\s*\{[^}]*grid-template-columns/);
    expect(css).toMatch(/@media[^{]*max-width[^{]*\{[^@]*\.waiting-col\s*\{[^}]*order:\s*-1/);
    expect(readFileSync(join(ROOT, "src/web/index.html"), "utf8")).not.toMatch(/<style/i);
  });
});
