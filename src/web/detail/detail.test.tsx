import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Box, Console, SpecFeature, Task } from "../../shared/model.ts";
import { createApp } from "../../server/app.ts";
import { loadDispatchTable } from "../../server/line/table.ts";
import { dispatchStatePath, readDispatchState } from "../../server/local/dispatch-state.ts";
import { createSeedSource } from "../../server/source/seed.ts";
import { parseRoute } from "../route.ts";
import { Shell } from "../Shell.tsx";
import { TestShell } from "../testing.tsx";
import { DetailPage } from "./DetailPage.tsx";
import { walkOf } from "./Walked.tsx";

const ROOT = resolve(import.meta.dirname, "..", "..", "..");
const seedDir = join(ROOT, "seed");
const HOST = "127.0.0.1:4870";

const app = createApp({
  port: 4870,
  repo: "seed/example",
  source: "seed",
  hasCredential: () => false,
  webRoot: "/nonexistent",
  reader: createSeedSource(seedDir),
  line: {
    table: loadDispatchTable(ROOT),
    account: "seed-owner",
    dispatchRecords: () => readDispatchState(dispatchStatePath({ source: "seed", local_path: ROOT, seedDir })),
    traces: () => ({ get: () => [] }),
  },
});
const get = (p: string) => app.request(p, { headers: { Host: HOST } });
const info = (await (await get("/api/console")).json()) as Console;
const tasks = ((await (await get("/api/tasks")).json()) as { tasks: Task[] }).tasks;
const now = info.now;

const render = (el: ReactNode): string => renderToStaticMarkup(<TestShell>{el}</TestShell>);
const page = (n: number | null, extra: Partial<Parameters<typeof DetailPage>[0]> = {}): string =>
  render(<DetailPage number={n} raw={String(n)} tasks={tasks} now={now} {...extra} />);
const inBox = (box: Box): Task[] => tasks.filter((t) => t.place?.box === box);
const pick = (box: Box): Task => {
  const t = inBox(box)[0];
  if (!t) throw new Error(`seed 裡沒有放在「${box}」的任務`);
  return t;
};

// 動作按鈕的名字。分頁的 tab 與「工廠底層」的開關不算動作按鈕（開關只改畫面，B5）。
const names = (html: string): string[] =>
  [...html.matchAll(/<button([^>]*)>([\s\S]*?)<\/button>/g)]
    .filter(
      (m) =>
        !(m[1] as string).includes('role="tab"') &&
        !(m[1] as string).includes("data-factory-toggle") &&
        !(m[1] as string).includes("data-jump") &&
        !(m[1] as string).includes("data-body-toggle"),
    )
    .map((m) => (m[2] as string).replace(/<[^>]*>/g, ""));
// 「現在」那一塊：從它的開頭到下一塊（走過的路的外框）的開頭。裡面還有別的 section，不能用第一個 </section> 切。
const nowPart = (html: string): string => /data-block="now"[\s\S]*?(?=id="detail-walked")/.exec(html)?.[0] ?? "";
const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

describe("路由（R4.1、R4.2）", () => {
  it("#/task/107 是編號 107；不合法的編號是 null", () => {
    expect(parseRoute("#/task/107")).toEqual({ page: "task", number: 107, raw: "107" });
    expect(parseRoute("#/task/abc")).toMatchObject({ page: "task", number: null, raw: "abc" });
    expect(parseRoute("#/task/0")).toMatchObject({ number: null });
    expect(parseRoute("#/task/-3")).toMatchObject({ number: null });
    expect(parseRoute("#/task/1.5")).toMatchObject({ number: null });
    expect(parseRoute("#/task/")).toMatchObject({ number: null });
  });
  it("首頁與規格頁的路由照舊", () => {
    expect(parseRoute("")).toEqual({ page: "home" });
    expect(parseRoute("#/specs")).toEqual({ page: "specs" });
    expect(parseRoute("#/specs/alpha")).toEqual({ page: "spec", name: "alpha" });
  });
});

describe("詳細頁骨架（R4、R6）", () => {
  it("#/task/107 畫出十一個區塊：主欄七個由上到下，側欄三個", () => {
    const html = page(107);
    const blocks = [...html.matchAll(/data-block="([a-z]+)"/g)].map((m) => m[1]);
    expect(blocks).toEqual(["top", "now", "walked", "timeline", "stations", "pull", "body", "container", "summary", "relations", "factory"]);
    const main = /data-column="main"[\s\S]*?(?=data-column="side")/.exec(html)?.[0] ?? "";
    const side = /data-column="side"[\s\S]*/.exec(html)?.[0] ?? "";
    const inPart = (s: string): (string | undefined)[] => [...s.matchAll(/data-block="([a-z]+)"/g)].map((m) => m[1]);
    expect(inPart(main)).toEqual(["now", "walked", "timeline", "stations", "pull", "body", "container"]);
    expect(inPart(side)).toEqual(["summary", "relations", "factory"]);
  });
  it("審查、合併、核准、回答、退回上一個標籤這些按鈕只在「現在」裡", () => {
    for (const t of tasks.filter((x) => x.state === "open")) {
      const html = page(t.number);
      const outside = html.replace(nowPart(html), "");
      expect(names(outside), `#${t.number}`).toEqual([]);
    }
  });
  it("頂端有跳轉：都是 type=button，沒有 href，每一顆對到主欄一個 id", () => {
    const html = page(107);
    const jumps = [...html.matchAll(/<button([^>]*data-jump[^>]*)>/g)].map((m) => m[1] as string);
    expect(jumps.length).toBe(5);
    for (const j of jumps) {
      expect(j).toContain('type="button"');
      const id = /data-jump="([^"]+)"/.exec(j)?.[1] ?? "";
      expect(id).toMatch(/^detail-/);
      expect(html).toContain(`id="${id}"`);
    }
    expect(html).not.toMatch(/<a [^>]*href="#/);
  });
  it("找不到任務沒有兩欄也沒有跳轉", () => {
    for (const html of [page(99999), page(null, { raw: "abc" })]) {
      expect(html).not.toContain("data-column");
      expect(html).not.toContain("data-jump");
    }
  });
  it("已關掉的任務寫「這筆任務已經關掉。」，沒有退回上一個標籤", () => {
    const t = tasks.find((x) => x.state === "closed")!;
    const html = page(t.number);
    expect(html).toContain("這筆任務已經關掉。");
    expect(html).not.toContain("退回上一個標籤");
    expect(names(html)).toEqual([]);
  });
  it("窄的時候側欄接在主欄後面：styles.css 有兩欄與窄時單欄的規則", () => {
    const css = readFileSync(join(ROOT, "src/web/styles.css"), "utf8");
    expect(css).toMatch(/\.detail-columns\s*\{[^}]*grid-template-columns/);
    expect(css).toMatch(/@media[^{]*max-width[^{]*\{[^@]*\.detail-columns\s*\{[^}]*grid-template-columns:\s*1fr/);
  });
  it("每一個標題都是主加副：標題下面緊接著副標題", () => {
    const html = page(107);
    const titles = html.match(/class="heading-title"/g)?.length ?? 0;
    const subs = html.match(/class="heading-sub"/g)?.length ?? 0;
    expect(titles).toBeGreaterThanOrEqual(8);
    expect(subs).toBe(titles);
  });
  it("沒有「回產線」，主導覽在 Shell 裡（首頁是主導覽的第一格）", () => {
    expect(page(107)).not.toContain("回產線");
    const shell = renderToStaticMarkup(
      <TestShell>
        <Shell info={info} route={{ page: "task", number: 107, raw: "107" }}>
          <DetailPage number={107} raw="107" tasks={tasks} now={now} />
        </Shell>
      </TestShell>,
    );
    expect(shell).toContain('aria-label="主導覽"');
    expect(shell).not.toContain("回產線");
  });
  it("#/task/abc 與 #/task/99999 畫出找不到，沒有回產線，導覽仍在", () => {
    const bad = page(null, { raw: "abc" });
    expect(bad).toContain("找不到 #abc");
    expect(bad).not.toContain("回產線");
    expect(bad).not.toContain('data-block="now"');
    const missing = page(99999);
    expect(missing).toContain("找不到 #99999");
    expect(missing).not.toContain("回產線");
    const shell = renderToStaticMarkup(
      <TestShell>
        <Shell info={info} route={{ page: "task", number: 99999, raw: "99999" }}>
          <DetailPage number={99999} raw="99999" tasks={tasks} now={now} />
        </Shell>
      </TestShell>,
    );
    expect(shell).toContain('aria-label="主導覽"');
    expect(shell).toContain("找不到 #99999");
  });
  it("容器那一塊：第一次讀之前寫「正在讀容器」，不再寫 #59", () => {
    const html = page(107);
    expect(html).toContain("正在讀容器");
    expect(html).not.toContain("容器狀態與 log 在 #59");
    expect(html).not.toContain("沒有容器在跑");
  });
});

describe("走過的路（R6.7–R6.9）", () => {
  // seed 裡沒有剛好退回一次的任務，用 #107 改邊：入口、分辨、實作、審查，被退回實作，現在在實作。
  it("退回過的任務有一個「退回後」的方塊，副標題寫「退回 1 次」", () => {
    const base = tasks.find((x) => x.number === 107)!;
    const edges = base.line.edges.map((e) =>
      e.from === "審查" && e.to === "實作" ? { ...e, count: 1 } : e.from === "審查" && e.to === "驗證" ? { ...e, count: 0 } : e,
    );
    const t: Task = { ...base, line: { ...base.line, edges, current: "實作" } };
    expect(walkOf(t.line).map((s) => s.station + (s.again ? "*" : ""))).toEqual(["入口", "分辨", "實作", "審查", "實作*"]);
    const html = render(<DetailPage number={107} tasks={[t]} now={now} />);
    expect(html.match(/（退回後）/g)).toHaveLength(1);
    expect(html).toContain("4 站 · 退回 1 次");
  });
  it("seed 的 #112 退回過兩輪：M 是重複出現的次數，寫退回 4 次", () => {
    expect(walkOf(tasks.find((x) => x.number === 112)!.line).map((s) => s.station + (s.again ? "*" : ""))).toEqual([
      "入口", "分辨", "實作", "審查", "驗證", "實作*", "審查*", "驗證*", "實作*",
    ]);
    expect(page(112)).toContain("5 站 · 退回 4 次");
  });
  it("沒退回過的任務沒有「退回後」，副標題寫退回 0 次", () => {
    const t = tasks.find((x) => x.state === "open" && walkOf(x.line).every((s) => !s.again))!;
    const html = page(t.number);
    expect(html).not.toContain("（退回後）");
    expect(html).toContain("退回 0 次");
  });
  // #100：副標與站框疊在一起。Mantine 的 List 把 li 的行高壓住，站框的邊框溢出蓋到副標。
  it("站框那一排與副標之間有間距，每個項目有自己的行高", () => {
    const css = readFileSync(join(ROOT, "src/web/styles.css"), "utf8");
    const rule = (sel: string) => css.match(new RegExp(`(?:^|\\n)${sel.replace(/\./g, "\\.")}\\s*\\{([^}]*)\\}`))?.[1] ?? "";
    expect(rule(".walked")).toMatch(/margin-top:\s*(?!0\b)\S+/);
    expect(rule(".walked-item")).toMatch(/line-height:\s*(?!0\b)\S+/);
  });
  it("順序：入口在最前面", () => {
    for (const t of tasks) expect(walkOf(t.line)[0]?.station, `#${t.number}`).toBe("入口");
  });
  it("現在的站帶「現在」標記", () => {
    const t = pick("實作");
    expect(page(t.number)).toContain("（現在）");
  });
});

describe("各站分頁與 PR 卡（R6.10–R6.15）", () => {
  it("沒走過的站，分頁寫沒走過", () => {
    const t = tasks.find((x) => x.line.stations.some((s) => !s.visited && s.not_visited_note))!;
    const s = t.line.stations.find((x) => !x.visited)!;
    const html = page(t.number, { initialStation: s.station });
    expect(html).toContain("not-visited");
    expect(html).toContain(s.not_visited_note!);
  });
  it("分頁裡沒有任何動作按鈕", () => {
    const t = pick("驗證關卡");
    for (const s of ["分辨", "實作", "審查", "驗證"] as const) {
      const html = page(t.number, { initialStation: s });
      const panel = html.split('class="station-panel"')[1] ?? "";
      expect(names(panel), s).toEqual([]);
    }
  });
  it("沒有 PR 的任務，PR 卡寫沒有", () => {
    const t = tasks.find((x) => x.pulls.length === 0 && x.state === "open")!;
    expect(page(t.number)).toContain("這筆任務沒有 PR");
  });
  it("有 PR 的任務，PR 卡列出編號與 CI", () => {
    const t = tasks.find((x) => x.pulls.length > 0)!;
    expect(/data-block="pull"[\s\S]*?<\/section>/.exec(page(t.number))?.[0]).toContain(`#${t.pulls[0]!.number}`);
  });
});

describe("「現在」與按鈕（R5、R6.2–R6.6）", () => {
  const dupes = (n: string[]): string[] => n.filter((x, i) => n.indexOf(x) !== i);

  it("每一框：每一顆按鈕只出現一次；退回上一個標籤在最下面", () => {
    for (const t of tasks.filter((x) => x.state === "open")) {
      const all = names(page(t.number));
      expect(dupes(all), `#${t.number} ${t.place?.box}`).toEqual([]);
      const stepAt = all.findIndex((n) => n.startsWith("從 "));
      if (stepAt >= 0) expect(stepAt, `#${t.number}`).toBe(all.length - 1);
    }
  });

  it("規格關卡：核准與退回按鈕旁有那一道文件全文", async () => {
    const t = pick("規格關卡");
    const list = ((await (await get("/api/specs")).json()) as { specs: { name: string; issue: number | null }[] }).specs;
    const hit = list.find((s) => s.issue === t.number);
    expect(hit, "seed 的規格要有來源任務是這一筆的").toBeDefined();
    const feature = (await (await get(`/api/specs/${hit!.name}`)).json()) as SpecFeature;
    const html = page(t.number, { spec: { phase: "loaded", feature } });
    const now = nowPart(html);
    expect(names(now)).toEqual(expect.arrayContaining(["核准"]));
    const gate = ["requirements", "design", "tasks"].find((g) => html.includes(`${g}：等廠主判斷`))!;
    const doc = feature.files[`${gate}.md`]!.content.split("\n").find((l) => l.trim() !== "")!;
    expect(now).toContain(esc(doc));
  });
  it("規格關卡：規格還沒讀回來時不畫核准", () => {
    const t = pick("規格關卡");
    expect(names(nowPart(page(t.number, { spec: { phase: "loading" } })))).not.toContain("核准");
    const failed = nowPart(page(t.number, { spec: { phase: "failed", reason: "HTTP 502" } }));
    expect(failed).toContain("HTTP 502");
    expect(names(failed)).not.toContain("核准");
  });

  // seed 的審查關卡那筆沒有 PR，驗證關卡那筆證據算數。要驗有 PR 與沒證據的情況，從 seed 的任務改。
  const solo = (t: Task): ReactNode => <DetailPage number={t.number} tasks={[t]} now={now} />;

  it("審查關卡：沒有開著的 PR 時只寫一句話", () => {
    const t = pick("審查關卡");
    expect(nowPart(render(solo(t)))).toContain("沒有開著的 PR");
    expect(names(render(solo(t))).join("")).not.toContain("送出評論");
  });
  it("審查關卡：有 PR 時只有送評論，加上退回", () => {
    const t: Task = { ...pick("審查關卡"), pulls: tasks.find((x) => x.number === 107)!.pulls };
    const n = names(nowPart(render(solo(t))));
    expect(n.filter((x) => x === "送出評論")).toHaveLength(1);
    expect(n.join("")).not.toMatch(/核准|合併|送出回答/);
  });

  it("驗證關卡：有證據的 PR 證據是展開的，而且有合併按鈕", () => {
    const t0 = pick("驗證關卡");
    // CI 在 seed 裡不一定是綠的，合併按鈕有 CI 紅的擋。這裡驗證據那一條，所以 CI 設成綠。
    const t: Task = { ...t0, pulls: t0.pulls.map((p) => ({ ...p, ci: "success" })) };
    const open = t.pulls.filter((p) => p.state === "open" && p.evidence_valid);
    expect(open.length, "seed 要有證據算數的驗證關卡任務").toBeGreaterThan(0);
    const html = nowPart(render(solo(t)));
    expect(html).toContain("<details open");
    for (const p of open) expect(names(html)).toContain(`合併 PR #${p.number}`);
  });
  it("驗證關卡：沒有證據的 PR 沒有合併按鈕", () => {
    const t0 = pick("驗證關卡");
    const t: Task = { ...t0, pulls: t0.pulls.map((p) => ({ ...p, evidence: null, evidence_valid: false })) };
    const html = nowPart(render(solo(t)));
    expect(html).toContain("沒有證據");
    expect(names(html).join("|")).not.toContain("合併");
  });

  it("補資訊：分辨站的提問與回答；待決定：兩個決定按鈕", () => {
    const info = pick("補資訊");
    expect(names(nowPart(page(info.number)))).toContain("送出回答");
    const decide = pick("待決定");
    const n = names(nowPart(page(decide.number)));
    expect(n).toContain("送回分辨（fac-triage）");
    expect(n).toContain("不做（fac-wont-do）");
  });

  it("實作：只有退回上一個標籤", () => {
    for (const t of inBox("實作")) {
      const n = names(page(t.number));
      expect(n.every((x) => x.startsWith("從 ")), `#${t.number}：${n.join("、")}`).toBe(true);
    }
  });
  it("上線與監控（seed 裡是空的，用實作那筆改框驗）：只有退回上一個標籤", () => {
    const base = inBox("實作").find((t) => t.line.previous_state !== null)!;
    for (const box of ["上線", "監控"] as const) {
      const fake: Task = { ...base, place: { ...base.place!, box } };
      const html = render(<DetailPage number={fake.number} tasks={[fake]} now={now} />);
      const n = names(html);
      expect(n.length, box).toBe(1);
      expect(n[0], box).toMatch(/^從 .* 退回 /);
    }
  });

  it("畫面分支：一句話，沒有動作按鈕（退回以外）", () => {
    const t = pick("畫面分支");
    const n = names(page(t.number));
    expect(n.every((x) => x.startsWith("從 "))).toBe(true);
    expect(nowPart(page(t.number))).toContain("畫面分支");
  });

  it("關掉的任務：沒有任何按鈕", () => {
    const t = tasks.find((x) => x.state === "closed")!;
    expect(names(page(t.number))).toEqual([]);
    expect(nowPart(page(t.number))).toContain("已經關掉");
  });

  it("等廠主的任務頂端有等待標籤，排隊的沒有", () => {
    const w = tasks.find((x) => x.place?.state === "waiting")!;
    expect(page(w.number)).toContain("age-badge");
    const q = tasks.find((x) => x.place?.state === "queued")!;
    expect(page(q.number)).not.toContain("age-badge");
  });
});
