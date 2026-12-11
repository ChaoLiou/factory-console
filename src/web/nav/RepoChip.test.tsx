// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Console } from "../../shared/model.ts";
import { POLL_INTERVAL_MS } from "../../shared/poll.ts";
import type { Route } from "../route.ts";
import { Providers } from "../Providers.tsx";
import { cleanupTestRoots, createTestRoot } from "../testRoots.ts";
import { RepoChip } from "./RepoChip.tsx";
import type { PollView } from "./TopBar.tsx";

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
  expect(cleanupTestRoots(), "測試結束時還有沒清掉的計時器").toBe(0);
  document.body.innerHTML = "";
});

const info: Console = { repo: "o/r", has_credential: false, source: "seed", now: "2026-01-01T03:20:00Z" };

async function mount(props: { info?: Console | null; route?: Route; poll?: PollView }): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  await act(async () => {
    createTestRoot(host).render(
      <Providers forceColorScheme="light">
        <p id="outside">外面</p>
        <RepoChip info={props.info === undefined ? info : props.info} route={props.route ?? { page: "specs" }} poll={props.poll} />
      </Providers>,
    );
  });
  return host;
}

const chip = (h: HTMLElement): HTMLElement => h.querySelector<HTMLElement>(".repo-chip")!;
const button = (h: HTMLElement): HTMLButtonElement => h.querySelector<HTMLButtonElement>(".repo-chip-button")!;
const pop = (h: HTMLElement): HTMLElement | null => h.querySelector<HTMLElement>(".repo-popover");

const hoverIn = (el: HTMLElement): Promise<void> =>
  act(async () => {
    el.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, relatedTarget: document.body }));
  });
const hoverOut = (el: HTMLElement): Promise<void> =>
  act(async () => {
    el.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }));
  });
const key = (k: string): Promise<void> =>
  act(async () => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
  });

describe("RepoChip 平常的畫面", () => {
  it("浮層沒開：查不到憑證文字與「HH:MM 更新」，圓鈕只有縮寫，aria-label 是全名", async () => {
    for (const has of [true, false]) {
      document.body.innerHTML = "";
      const h = await mount({ info: { ...info, repo: "factory-console", has_credential: has } });
      expect(pop(h)).toBeNull();
      expect(h.textContent).not.toContain("有憑證，按鈕會送出");
      expect(h.textContent).not.toContain("按鈕不會送出");
      expect(h.textContent).not.toMatch(/\d\d:\d\d.*更新/);
      expect(button(h).textContent).toBe("FC");
      expect(button(h).getAttribute("aria-label")).toBe("factory-console");
      expect(button(h).getAttribute("aria-expanded")).toBe("false");
      expect(button(h).className).toContain("round-btn");
    }
  });

  it("長 repo 名不改變圓鈕的 class", async () => {
    const a = await mount({ info: { ...info, repo: "a-b" } });
    const short = button(a).className;
    document.body.innerHTML = "";
    const b = await mount({ info: { ...info, repo: "a-very-long-repository-name-that-goes-on-and-on" } });
    expect(button(b).className).toBe(short);
    expect(button(b).textContent).toBe("AV");
  });

  it("沒憑證：元件上有紅點；有憑證：沒有", async () => {
    let h = await mount({ info: { ...info, has_credential: false } });
    expect(button(h).querySelector(".repo-chip-dot")).not.toBeNull();
    document.body.innerHTML = "";
    h = await mount({ info: { ...info, has_credential: true } });
    expect(button(h).querySelector(".repo-chip-dot")).toBeNull();
  });

  it("info 是 null 或 repo 是空字串：停用的灰圓，沒有字、紅點、aria 開關屬性；hover、focus、click 都不開浮層", async () => {
    for (const i of [null, { ...info, repo: "" }]) {
      document.body.innerHTML = "";
      const h = await mount({ info: i });
      expect(button(h).disabled).toBe(true);
      expect(button(h).textContent).toBe("");
      expect(button(h).hasAttribute("aria-label")).toBe(false);
      expect(button(h).hasAttribute("aria-expanded")).toBe(false);
      expect(button(h).hasAttribute("aria-controls")).toBe(false);
      expect(h.querySelector(".repo-chip-dot")).toBeNull();
      await hoverIn(chip(h));
      await act(async () => button(h).focus());
      await act(async () => button(h).click());
      expect(pop(h)).toBeNull();
    }
  });

  it("浮層開著時 info 變成 null：浮層消失；再給資料不會自動彈開", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createTestRoot(host);
    const render = (i: Console | null): Promise<void> =>
      act(async () => {
        root.render(
          <Providers forceColorScheme="light">
            <RepoChip info={i} route={{ page: "specs" }} />
          </Providers>,
        );
      });
    await render(info);
    await act(async () => button(host).click());
    expect(pop(host)).not.toBeNull();
    await render(null);
    expect(pop(host)).toBeNull();
    await render(info);
    expect(pop(host)).toBeNull();
  });

  it("是一顆 button，不是連結；aria-controls 有值", async () => {
    const h = await mount({});
    expect(button(h).tagName).toBe("BUTTON");
    expect(button(h).getAttribute("type")).toBe("button");
    expect(chip(h).querySelector("a")).toBeNull();
    expect(button(h).getAttribute("aria-controls")).toBeTruthy();
  });
});

describe("RepoChip 開與收", () => {
  it("hover 開，移開收", async () => {
    const h = await mount({});
    await hoverIn(chip(h));
    expect(pop(h)).not.toBeNull();
    expect(button(h).getAttribute("aria-expanded")).toBe("true");
    expect(pop(h)!.id).toBe(button(h).getAttribute("aria-controls"));
    await hoverOut(chip(h));
    expect(pop(h)).toBeNull();
  });

  it("鍵盤聚焦開，焦點離開收", async () => {
    const h = await mount({});
    await act(async () => button(h).focus());
    expect(pop(h)).not.toBeNull();
    await act(async () => button(h).blur());
    expect(pop(h)).toBeNull();
  });

  it("點一下開；點開之後滑鼠移開不收", async () => {
    const h = await mount({});
    await act(async () => button(h).click());
    expect(pop(h)).not.toBeNull();
    await hoverOut(chip(h));
    expect(pop(h)).not.toBeNull();
  });

  it("Escape 收", async () => {
    const h = await mount({});
    await act(async () => button(h).click());
    expect(pop(h)).not.toBeNull();
    await key("Escape");
    expect(pop(h)).toBeNull();
  });

  it("點外面收", async () => {
    const h = await mount({});
    await act(async () => button(h).click());
    expect(pop(h)).not.toBeNull();
    await act(async () => {
      h.querySelector("#outside")!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    expect(pop(h)).toBeNull();
  });

  it("點浮層裡面不收", async () => {
    const h = await mount({});
    await act(async () => button(h).click());
    await act(async () => {
      pop(h)!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    expect(pop(h)).not.toBeNull();
  });
});

describe("RepoChip 浮層內容", () => {
  it("非首頁：全名、憑證狀態、HH:MM 更新", async () => {
    const h = await mount({ info: { ...info, repo: "owner/some-repo" } });
    await act(async () => button(h).click());
    const t = pop(h)!.textContent!;
    expect(t).toContain("owner/some-repo");
    expect(t).toContain("沒有憑證，按鈕不會送出");
    expect(t).toContain("03:20 UTC 更新");
    expect(t).not.toContain("重讀");
  });

  it("有憑證：寫「有憑證，按鈕會送出」", async () => {
    const h = await mount({ info: { ...info, has_credential: true } });
    await act(async () => button(h).click());
    expect(pop(h)!.textContent).toContain("有憑證，按鈕會送出");
  });

  it("首頁給 poll：用 UpdatedAt 的文字", async () => {
    const h = await mount({ route: { page: "home" }, poll: { lastOk: "2026-01-01T03:20:30Z", intervalMs: POLL_INTERVAL_MS, stale: null } });
    await act(async () => button(h).click());
    expect(pop(h)!.textContent).toContain(`03:20 UTC 更新 · 每 ${POLL_INTERVAL_MS / 1000} 秒重讀`);
  });

  it("首頁 stale 有值：浮層含警告文字，元件上只有紅點、沒有另外的記號", async () => {
    const h = await mount({
      info: { ...info, has_credential: true },
      route: { page: "home" },
      poll: { lastOk: "2026-01-01T03:20:30Z", intervalMs: POLL_INTERVAL_MS, stale: { at: "2026-01-01T03:20:00Z", reason: "額度用完" } as PollView["stale"] },
    });
    expect(button(h).textContent).toBe("O/");
    expect(button(h).querySelector(".repo-chip-dot")).toBeNull();
    await act(async () => button(h).click());
    expect(pop(h)!.textContent).toContain("讀不到，顯示的是 03:20 UTC 的資料");
  });

  it("浮層裡沒有按鈕、連結或表單，也沒有任何送出", async () => {
    const h = await mount({ route: { page: "home" }, poll: { lastOk: null, intervalMs: POLL_INTERVAL_MS, stale: null } });
    await act(async () => button(h).click());
    expect(pop(h)!.querySelector("button, a, form, input")).toBeNull();
  });
});

describe("RepoChip 樣式規則", () => {
  it("styles.css：圓鈕沒有自己的寬高（與鈴鐺共用 round-btn），紅點定位在圓鈕角上", () => {
    const css = readFileSync(join(import.meta.dirname, "..", "styles.css"), "utf8");
    const block = (sel: string): string => new RegExp(`\\.${sel}\\s*\\{[^}]*\\}`).exec(css)?.[0] ?? "";
    expect(block("repo-chip-button")).not.toMatch(/(^|[^-])(width|height):/);
    expect(block("repo-chip-dot")).toContain("position: absolute");
  });
});
