// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanupTestRoots, createTestRoot } from "../testRoots.ts";
import { Providers } from "../Providers.tsx";
import { LoosenDialog } from "./LoosenDialog.tsx";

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
});

const SPEC = "沒有人看過就開始實作。做錯方向要到證據才看得到，那時候已經實作完了";

async function render(released: { id: string; name: string }[], always = ["待補充", "外迴圈"]) {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  const host = document.createElement("div");
  document.body.append(host);
  await act(async () => {
    createTestRoot(host).render(
      <Providers>
        <LoosenDialog released={released} alwaysStop={always} onConfirm={onConfirm} onCancel={onCancel} />
      </Providers>,
    );
  });
  return { onConfirm, onCancel };
}
const btn = (t: string): HTMLButtonElement =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === t)!;

describe("LoosenDialog", () => {
  it("只列被放掉的格；規格三格同一句", async () => {
    await render([
      { id: "requirements", name: "規格：需求與畫面" },
      { id: "design", name: "規格：技術設計" },
    ]);
    const items = [...document.querySelectorAll("li")];
    expect(items).toHaveLength(2);
    for (const li of items) expect(li.textContent).toContain(SPEC);
    expect(document.body.textContent).not.toContain("審查標出的風險");
  });

  it("審查與證據各一句；沒有 key 的格退回通用一句", async () => {
    await render([
      { id: "review", name: "審查" },
      { id: "verify", name: "證據" },
      { id: "other", name: "別的" },
    ]);
    const t = [...document.querySelectorAll("li")].map((l) => l.textContent);
    expect(t[0]).toContain("審查標出的風險不會有人先看");
    expect(t[1]).toContain("上線站不回滾，壞了要你自己回滾");
    expect(t[2]).toContain("沒有人先看就往下走");
  });

  it("照樣停的項目取自 always_stop", async () => {
    await render([{ id: "review", name: "審查" }], ["甲項", "乙項"]);
    expect(document.querySelector(".loosen-always")?.textContent).toContain("甲項、乙項");
  });

  it("按「我了解」才呼叫送出", async () => {
    const { onConfirm, onCancel } = await render([{ id: "review", name: "審查" }]);
    expect(onConfirm).not.toHaveBeenCalled();
    await act(async () => btn("我了解").click());
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("取消與 Esc 不送出", async () => {
    const { onConfirm, onCancel } = await render([{ id: "review", name: "審查" }]);
    await act(async () => btn("取消").click());
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
