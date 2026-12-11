// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { EventResult } from "../../shared/model.ts";
import { all, button, click, mount, settings, stubMatchMedia, text } from "../settings/gateTestKit.tsx";
import { cleanupTestRoots } from "../testRoots.ts";
import { NewTask } from "./NewTask.tsx";

beforeAll(stubMatchMedia);
afterEach(() => {
  expect(cleanupTestRoots()).toBe(0);
  document.body.innerHTML = "";
});

function typeInto(el: HTMLInputElement | HTMLTextAreaElement, v: string): Promise<void> {
  const proto = el instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
  return act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const fillTitle = (): Promise<void> => typeInto(document.querySelector<HTMLInputElement>("input[type=text], input:not([type])")!, "標題");
const radio = (name: string): HTMLInputElement | undefined =>
  [...document.querySelectorAll<HTMLInputElement>("input[type=radio]")].find(
    (r) => document.querySelector(`label[for="${r.id}"]`)?.textContent === name,
  );
const submit = (): Promise<void> => click(button("開任務"));

const mk = () => vi.fn(async (_p: string, _b: unknown): Promise<EventResult> => ({ ok: true }));

describe("新任務視窗的套餐", () => {
  it("預設選照預設，寫出現在預設的名字，與「會原樣送出，之後由工人整理」", async () => {
    await mount(<NewTask settings={settings()} send={mk()} />);
    expect(radio("照預設")!.checked).toBe(true);
    expect(radio("這筆另外設")!.checked).toBe(false);
    expect(text()).toContain("工程師");
    expect(text()).toContain("會原樣送出，之後由工人整理");
  });

  it("預設不等於任何套餐時寫自訂", async () => {
    await mount(<NewTask settings={settings({ preset: "custom" })} send={mk()} />);
    expect(text()).toContain("自訂");
  });

  it("照預設送出不帶標籤欄位", async () => {
    const send = mk();
    await mount(<NewTask settings={settings()} send={send} onDone={() => {}} />);
    await fillTitle();
    await submit();
    expect(send).toHaveBeenCalledWith("/api/tasks", { title: "標題", body: "" });
    expect(Object.keys(send.mock.calls[0]![1] as object)).not.toContain("labels");
  });

  it("另外設時只能選四個套餐之一，送出帶套餐標籤且不帶狀態標籤", async () => {
    const send = mk();
    await mount(<NewTask settings={settings({ cells: all("auto"), preset: "autopilot" })} send={send} onDone={() => {}} />);
    await click(radio("這筆另外設"));
    // 預設已是自動，換成工程師是改嚴，直接送。
    await click(button("工程師"));
    await fillTitle();
    await submit();
    expect(send).toHaveBeenCalledWith("/api/tasks", { title: "標題", body: "", labels: ["fac-gate-engineer"] });
    const labels = (send.mock.calls[0]![1] as { labels: string[] }).labels;
    expect(labels.every((l) => l.startsWith("fac-gate-"))).toBe(true);
  });

  it("另外設的選項只有 gates.json 的套餐，不含照預設", async () => {
    await mount(<NewTask settings={settings()} send={mk()} />);
    await click(radio("這筆另外設"));
    const group = document.querySelector('[role="group"][aria-label="這筆的套餐"]')!;
    expect([...group.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["工程師", "autopilot"]);
  });

  it("另外設但還沒選套餐不能送出", async () => {
    const send = mk();
    await mount(<NewTask settings={settings()} send={send} onDone={() => {}} />);
    await click(radio("這筆另外設"));
    await fillTitle();
    expect(button("開任務")!.disabled).toBe(true);
  });

  it("比預設鬆先跳提醒，按我了解才送", async () => {
    const send = mk();
    await mount(<NewTask settings={settings()} send={send} onDone={() => {}} />);
    await click(radio("這筆另外設"));
    await click(button("autopilot"));
    await fillTitle();
    await submit();
    expect(send).not.toHaveBeenCalled();
    expect(document.querySelector('[role="alertdialog"]')).not.toBeNull();
    await click(button("取消"));
    expect(send).not.toHaveBeenCalled();
    await submit();
    await click(button("我了解"));
    expect(send).toHaveBeenCalledWith("/api/tasks", { title: "標題", body: "", labels: ["fac-gate-autopilot"] });
  });

  it("失敗顯示原因", async () => {
    const send = vi.fn(async (): Promise<EventResult> => ({ ok: false, error: "GitHub 說不行" }));
    await mount(<NewTask settings={settings()} send={send} onDone={() => {}} />);
    await fillTitle();
    await submit();
    expect(text()).toContain("GitHub 說不行");
  });

  it("設定讀不到時只能照預設，不問套餐", async () => {
    await mount(<NewTask settings={null} send={mk()} />);
    expect(radio("這筆另外設")).toBeUndefined();
    expect(text()).toContain("會原樣送出，之後由工人整理");
  });
});
