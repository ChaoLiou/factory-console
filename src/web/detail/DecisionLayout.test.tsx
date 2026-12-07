import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Box, Console, Task } from "../../shared/model.ts";
import { createApp } from "../../server/app.ts";
import { loadDispatchTable } from "../../server/line/table.ts";
import { dispatchStatePath, readDispatchState } from "../../server/local/dispatch-state.ts";
import { createSeedSource } from "../../server/source/seed.ts";
import { TestShell } from "../testing.tsx";
import { DecisionLayout } from "./DecisionLayout.tsx";
import { DetailPage } from "./DetailPage.tsx";

const ROOT = resolve(import.meta.dirname, "..", "..", "..");
const HOST = "127.0.0.1:4870";
const app = createApp({
  port: 4870,
  repo: "seed/example",
  source: "seed",
  hasCredential: () => false,
  webRoot: "/nonexistent",
  reader: createSeedSource(join(ROOT, "seed")),
  line: {
    table: loadDispatchTable(ROOT),
    account: "seed-owner",
    dispatchRecords: () => readDispatchState(dispatchStatePath({ source: "seed", local_path: ROOT, seedDir: join(ROOT, "seed") })),
    traces: () => ({ get: () => [] }),
  },
});
const get = (p: string) => app.request(p, { headers: { Host: HOST } });
const info = (await (await get("/api/console")).json()) as Console;
const tasks = ((await (await get("/api/tasks")).json()) as { tasks: Task[] }).tasks;

const render = (el: ReactNode): string => renderToStaticMarkup(<TestShell>{el}</TestShell>);
const page = (n: number, extra: Partial<Parameters<typeof DetailPage>[0]> = {}): string =>
  render(<DetailPage number={n} raw={String(n)} tasks={tasks} now={info.now} repo={info.repo} {...extra} />);
const DECISION: Box[] = ["規格關卡", "審查關卡", "驗證關卡", "補資訊", "待決定"];
const inBox = (box: Box): Task | undefined => tasks.find((t) => t.place?.box === box);
const css = readFileSync(join(ROOT, "src/web/styles.css"), "utf8");

describe("DecisionLayout 元件", () => {
  it("DOM 順序是右、左、中", () => {
    const html = render(<DecisionLayout left={<i>L</i>} middle={<i>M</i>} right={<i>R</i>} />);
    expect(html.indexOf(">R<")).toBeLessThan(html.indexOf(">L<"));
    expect(html.indexOf(">L<")).toBeLessThan(html.indexOf(">M<"));
  });
  it("右欄 Now 下面有空的 data-slot=alert", () => {
    const html = render(<DecisionLayout left={null} middle={null} right={<i>R</i>} />);
    expect(html).toMatch(/<div[^>]*data-slot="alert"[^>]*><\/div>/);
  });
  it("styles.css：三欄、用 grid-template-areas 排回、右欄 sticky、左欄限高自己捲、窄時堆疊", () => {
    expect(css).toMatch(/\.decision-layout\s*\{[^}]*grid-template-areas:\s*"left middle right"/);
    expect(css).toMatch(/\.decision-right\s*\{[^}]*position:\s*sticky/);
    // 右欄不能比視窗高：寬時限高自己捲，窄時也限高，核准按鈕才不會被推到視窗外。
    expect(css).toMatch(/\.decision-right\s*\{[^}]*max-height:\s*calc\(100vh[^}]*overflow-y:\s*auto/);
    expect(css).toMatch(/@media[^{]*max-width[^{]*\{[^@]*\.decision-right\s*\{[^}]*max-height:\s*70vh/);
    expect(css).toMatch(/\.decision-left\s*\{[^}]*max-height[^}]*overflow-y:\s*auto/);
    expect(css).toMatch(/@media[^{]*max-width[^{]*\{[^@]*\.decision-layout\s*\{[^}]*grid-template-areas:\s*"right"\s*"left"\s*"middle"/);
    expect(css).toMatch(/\.decision-slot-alert:empty\s*\{[^}]*display:\s*none/);
  });
});

describe("詳細頁在決定框用三欄", () => {
  for (const box of DECISION) {
    it(`${box}：三欄、左欄與 Now 都在`, () => {
      const t = inBox(box);
      expect(t, `seed 裡沒有放在「${box}」的任務`).toBeDefined();
      const html = page(t!.number);
      expect(html).toContain("decision-layout");
      expect(html).toContain('data-block="now"');
      expect(html).toContain('aria-label="關聯的任務"');
      expect(html.indexOf('data-block="now"')).toBeLessThan(html.indexOf('aria-label="關聯的任務"'));
    });
  }
  it("其他框不用三欄、沒有左欄", () => {
    const others = tasks.filter((t) => t.place !== null && !DECISION.includes(t.place.box));
    expect(others.length).toBeGreaterThan(0);
    for (const t of others) {
      const html = page(t.number);
      expect(html, `#${t.number}`).not.toContain("decision-layout");
      expect(html, `#${t.number}`).not.toContain('aria-label="關聯的任務"');
    }
  });
  it("按鈕在 Now 裡，Now 之外沒有決定按鈕", () => {
    const t = inBox("審查關卡")!;
    const html = page(t.number);
    const now = /data-block="now"[\s\S]*?data-slot="alert"/.exec(html)?.[0] ?? "";
    expect(now).toContain("<button");
    const outside = html.replace(now, "");
    expect(/<button(?![^>]*(role="tab"|data-factory-toggle|data-jump|data-body-toggle))/.test(outside)).toBe(false);
  });
  it("規格關卡：ApprovalBar 仍在 Now 裡", () => {
    const t = inBox("規格關卡")!;
    const html = page(t.number);
    const now = /data-block="now"[\s\S]*?data-slot="alert"/.exec(html)?.[0] ?? "";
    expect(now.length).toBeGreaterThan(0);
    expect(html.match(/data-block="now"/g)?.length).toBe(1);
  });
  it("驗證關卡：Now 仍在右欄", () => {
    const t = inBox("驗證關卡")!;
    const html = page(t.number);
    const right = /class="decision-right"[\s\S]*?data-slot="alert"/.exec(html)?.[0] ?? "";
    expect(right).toContain('data-block="now"');
  });
  it("data-slot=alert 存在而且是空的", () => {
    const html = page(inBox("待決定")!.number);
    expect(html).toMatch(/<div[^>]*data-slot="alert"[^>]*><\/div>/);
  });
  it("左欄讀不到時中間與右欄照畫、按鈕可點", () => {
    const t = inBox("審查關卡")!;
    const html = page(t.number, { relation: { status: "unreadable", reason: "壞了" } as never });
    expect(html).toContain('data-frame="unreadable"');
    expect(html).toContain('data-block="top"');
    expect(html).toContain('data-block="walked"');
    expect(html).toMatch(/data-block="now"[\s\S]*<button/);
    expect(html).not.toMatch(/<button[^>]*disabled/);
  });
});
