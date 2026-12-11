// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { EventResult, GateSettings } from "../../shared/model.ts";
import { cleanupTestRoots, createTestRoot } from "../testRoots.ts";
import { Providers } from "../Providers.tsx";
import { SettingsContent } from "./SettingsContent.tsx";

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

const IDS = ["requirements", "design", "tasks", "review", "verify"];
const all = (v: "stop" | "auto"): Record<string, "stop" | "auto"> => Object.fromEntries(IDS.map((i) => [i, v]));
const PRESETS = [
  { id: "engineer", name: "工程師", label: "fac-gate-engineer", gates: all("stop") },
  { id: "autopilot", name: "autopilot", label: "fac-gate-autopilot", gates: all("auto") },
];

function settings(over: Partial<GateSettings> = {}): GateSettings {
  return {
    status: "ok",
    gates: IDS.map((id) => ({ id, name: `格-${id}` })),
    presets: PRESETS,
    cells: all("stop"),
    preset: "engineer",
    parallel: 3,
    legacy: null,
    factory_sha: "sha1",
    always_stop: ["外迴圈"],
    reviewed_label: "fac-gate-reviewed",
    saveable: true,
    ...over,
  };
}

async function render(s: GateSettings, save: (b: unknown) => Promise<EventResult> = async () => ({ ok: true } as EventResult), load = async () => s) {
  const host = document.createElement("div");
  document.body.append(host);
  await act(async () => {
    createTestRoot(host).render(
      <Providers>
        <SettingsContent load={load} save={save} />
      </Providers>,
    );
  });
}
const q = (sel: string): HTMLElement => document.querySelector<HTMLElement>(sel)!;
const text = (): string => document.body.textContent ?? "";
const saveBtn = (): HTMLButtonElement => [...document.querySelectorAll("button")].find((b) => b.textContent === "儲存")!;
const click = (el: Element): Promise<void> => act(async () => (el as HTMLElement).click());
const preset = (name: string): HTMLButtonElement =>
  [...document.querySelectorAll<HTMLButtonElement>(".settings-presets button")].find((b) => b.textContent === name)!;
const cell = (id: string, label: "停" | "自動"): HTMLButtonElement =>
  [...q(`[data-gate="${id}"]`).querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === label)!;
async function typeParallel(v: string): Promise<void> {
  const input = q('input[aria-label="最大工人數量"]') as HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, v);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("SettingsContent", () => {
  it("選套餐只填格，不送出", async () => {
    const save = vi.fn();
    await render(settings(), save);
    await click(preset("autopilot"));
    expect(cell("review", "自動").getAttribute("aria-checked")).toBe("true");
    expect(save).not.toHaveBeenCalled();
  });

  it("改一格後重新判斷：變自訂，改回又等於套餐", async () => {
    await render(settings());
    await click(cell("review", "自動"));
    expect(preset("工程師").getAttribute("aria-pressed")).toBe("false");
    expect(q('.settings-presets button:last-child').getAttribute("aria-pressed")).toBe("true");
    await click(cell("review", "停"));
    expect(preset("工程師").getAttribute("aria-pressed")).toBe("true");
  });

  it("parallel 為 null 寫「沒有設定」且不填數字", async () => {
    await render(settings({ parallel: null }));
    expect((q('input[aria-label="最大工人數量"]') as HTMLInputElement).value).toBe("");
    expect(text()).toContain("沒有設定");
  });

  it("沒有改動時儲存是灰的", async () => {
    await render(settings());
    expect(saveBtn().disabled).toBe(true);
    expect(text()).toContain("下一次排任務起生效");
  });

  it("讀失敗寫原因，不開放儲存", async () => {
    await render(settings({ status: "unreadable", error: "gates.json 讀不到" }));
    expect(text()).toContain("gates.json 讀不到");
    expect([...document.querySelectorAll("button")].some((b) => b.textContent === "儲存")).toBe(false);
  });

  it("讀不懂的格顯示讀不懂，不開放儲存", async () => {
    await render(settings({ cells: { ...all("stop"), review: "unreadable" }, preset: "unreadable", saveable: false }));
    expect(q('[data-gate="review"]').textContent).toContain("讀不懂");
    await click(cell("design", "自動"));
    expect(saveBtn().disabled).toBe(true);
  });

  it("工人數量非法時欄位旁有原因且灰掉", async () => {
    await render(settings());
    await typeParallel("33");
    expect(text()).toContain("要在 1 到 32 之間");
    expect(saveBtn().disabled).toBe(true);
    await typeParallel("2.5");
    expect(text()).toContain("要是 1 到 32 的整數");
    expect(saveBtn().disabled).toBe(true);
  });

  it("舊 autopilot 提示列出標籤", async () => {
    await render(settings({ legacy: { when: ["fac-kind-copy"] } }));
    expect(q(".settings-legacy").textContent).toContain("fac-kind-copy");
  });

  it("改嚴直接送出，不跳提醒；成功文字不含「馬上生效」", async () => {
    const save = vi.fn(async () => ({ ok: true }) as EventResult);
    await render(settings({ cells: all("auto"), preset: "autopilot" }), save);
    await click(cell("review", "停"));
    await click(saveBtn());
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    expect(save).toHaveBeenCalledWith({ cells: { ...all("auto"), review: "stop" }, parallel: 3, sha: "sha1" });
    expect(text()).toContain("已儲存，下一次排任務起生效");
    expect(text()).not.toContain("馬上生效");
  });

  it("改鬆先跳提醒；取消不送，我了解才送", async () => {
    const save = vi.fn(async () => ({ ok: true }) as EventResult);
    await render(settings(), save);
    await click(cell("verify", "自動"));
    await click(saveBtn());
    expect(q('[role="alertdialog"]').textContent).toContain("格-verify");
    await click([...document.querySelectorAll("button")].find((b) => b.textContent === "取消")!);
    expect(save).not.toHaveBeenCalled();
    await click(saveBtn());
    await click([...document.querySelectorAll("button")].find((b) => b.textContent === "我了解")!);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("失敗顯示原文，不顯示成功", async () => {
    await render(settings(), async () => ({ ok: false, error: "沒有憑證，按鈕不會送出" }));
    await typeParallel("4");
    await click(saveBtn());
    expect(text()).toContain("儲存失敗：沒有憑證，按鈕不會送出");
    expect(text()).not.toContain("已儲存");
  });

  it("「別人先改了」時重讀並顯示最新的", async () => {
    const load = vi.fn().mockResolvedValueOnce(settings()).mockResolvedValue(settings({ parallel: 9, factory_sha: "sha2" }));
    await render(settings(), async () => ({ ok: false, error: "別人先改了 factory.json，請重新整理後再存" }), load);
    await typeParallel("4");
    await click(saveBtn());
    expect(load).toHaveBeenCalledTimes(2);
    expect((q('input[aria-label="最大工人數量"]') as HTMLInputElement).value).toBe("9");
    expect(text()).toContain("別人先改了");
  });
});
