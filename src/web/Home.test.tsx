import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Console, Task } from "../shared/model.ts";
import { createApp } from "../server/app.ts";
import { loadDispatchTable } from "../server/line/table.ts";
import { dispatchStatePath, readDispatchState } from "../server/local/dispatch-state.ts";
import { createSeedSource } from "../server/source/seed.ts";
import { Home } from "./Home.tsx";
import { LineView } from "./line/LineView.tsx";
import { StationPanel } from "./line/StationPanel.tsx";
import { loadRelations, type RelationsState } from "./relations/useRelations.ts";
import { Shell } from "./Shell.tsx";
import { TestShell } from "./testing.tsx";

const ROOT = resolve(import.meta.dirname, "..", "..");
const seedDir = join(ROOT, "seed");
const HOST = "127.0.0.1:4870";

// seed 模式：真的走 server 的 /api/console 與 /api/tasks，再把回應畫出來。
async function loadSeed(): Promise<{ info: Console; tasks: Task[] }> {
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
  const { tasks } = (await (await get("/api/tasks")).json()) as { tasks: Task[] };
  return { info, tasks };
}

const section = (html: string, label: string): string => {
  const m = new RegExp(`<section[^>]*aria-label="${label}"[\\s\\S]*?</section>`).exec(html);
  if (!m) throw new Error(`找不到 ${label} 那一區`);
  return m[0];
};

describe("首頁（seed 模式）", async () => {
  const { info, tasks } = await loadSeed();
  const html = renderToStaticMarkup(
    <TestShell>
      <Shell info={info}>
        <Home tasks={tasks} />
      </Shell>
    </TestShell>,
  );

  it("三區都有任務", () => {
    expect(section(html, "等廠主")).toMatch(/<li/);
    expect(section(html, "開著的")).toMatch(/data-task="10\d"/);
    expect(section(html, "關掉的")).toContain('data-task="113"');
  });

  it("頂端有 repo 名稱與「沒有憑證，按鈕不會送出」", () => {
    expect(html).toContain("seed/example");
    expect(html).toContain("沒有憑證，按鈕不會送出");
  });

  it("有憑證時不標沒有憑證", () => {
    const withCred = renderToStaticMarkup(
      <TestShell>
        <Shell info={{ ...info, has_credential: true }}>
          <Home tasks={tasks} />
        </Shell>
      </TestShell>,
    );
    expect(withCred).not.toContain("沒有憑證");
  });

  it("等廠主每一筆旁邊寫它在等廠主做什麼", () => {
    const w = section(html, "等廠主");
    expect(w).toContain("回答分辨站的提問");
    expect(w).toContain("看證據，然後合併或退回");
  });

  it("帶兩個狀態標籤的那筆畫成異常", () => {
    const m = /<article[^>]*data-task="111"[\s\S]*?<\/article>/.exec(html);
    expect(m?.[0]).toContain("anomaly");
    expect(m?.[0]).toContain("異常");
    expect(m?.[0]).toMatch(/\bstation anomaly\b/);
  });

  it("沒異常的任務沒有異常標記", () => {
    const m = /<article[^>]*data-task="102"[\s\S]*?<\/article>/.exec(html);
    expect(m?.[0]).not.toContain("異常");
  });

  it("沒走的站帶「沒走」的 class，走過的不帶", () => {
    const m = /<article[^>]*data-task="112"[\s\S]*?<\/article>/.exec(html)?.[0] ?? "";
    // 顏色改由 styles.css 的變數給，框只帶 class。
    // 箭頭與次數：React Flow 在 server 端量不到停靠點，不畫箭頭，由 graph.test.ts 涵蓋。
    expect(m).toMatch(/class="[^"]*\bstation unvisited\b[^"]*"/);
    expect(m).toMatch(/class="[^"]*\bstation visited\b[^"]*"/);
  });

  it("每一筆任務八站橫排，標題、狀態標籤、類型標籤都在", () => {
    const m = /<article[^>]*data-task="102"[\s\S]*?<\/article>/.exec(html)?.[0] ?? "";
    for (const s of ["入口", "分辨", "規格", "實作", "審查", "驗證", "上線", "監控"]) {
      expect(m).toContain(`data-station="${s}"`);
    }
    expect(m).toContain("範例：把頁尾文字改短");
    expect(m).toContain("fac-ready");
    expect(m).toContain("fac-kind-copy");
  });

  it("畫面上找不到相對時間", () => {
    const text = html.replace(/<[^>]+>/g, " ");
    expect(text).not.toMatch(/前|ago/);
  });

  it("時間是絕對時間", () => {
    const panel = renderToStaticMarkup(
      <TestShell>
        <LineView task={tasks.find((t) => t.number === 104)!} initialSelected="分辨" />
      </TestShell>,
    );
    expect(panel).toContain("2026-01-06 10:31 UTC");
  });
});

describe("關係區（seed 模式）", async () => {
  const { info, tasks } = await loadSeed();
  const none = { parent: null, children: [], blocked_by: [], blocks: [], mentioned_by: [] };
  const homeWith = (relations: RelationsState): string =>
    renderToStaticMarkup(
      <TestShell>
        <Shell info={info}>
          <Home tasks={tasks} relations={relations} />
        </Shell>
      </TestShell>,
    );
  const card = (html: string, n: number): string =>
    new RegExp(`<article[^>]*data-task="${n}"[\\s\\S]*?</article>`).exec(html)?.[0] ?? "";

  it("請求還沒回來：任務卡已畫出，關係區寫「讀取關係中」", () => {
    const html = homeWith({ phase: "loading" });
    expect(card(html, 102)).toContain("範例：把頁尾文字改短");
    expect(card(html, 102)).toContain("讀取關係中");
  });

  it("unreadable 與 no-credential 各一筆：任務卡照畫，關係區是那一行字", () => {
    const html = homeWith({
      phase: "loaded",
      status: "ok",
      relations: {
        102: { status: "unreadable", ...none, reason: "boom 502" },
        104: { status: "no-credential", ...none },
        107: { status: "ok", ...none },
      },
    });
    const a = card(html, 102);
    expect(a).toContain("範例：把頁尾文字改短");
    expect(a).toContain('data-station="入口"');
    expect(a).toMatch(/class="[^"]*relation-notice[^"]*"[^>]*>關係讀不到：boom 502</);
    expect(card(html, 104)).toContain("沒有憑證，讀不到關係");
    expect(card(html, 107)).not.toContain("relation-notice");
  });

  it("最上層 no-credential：每一筆都寫「沒有憑證，讀不到關係」", () => {
    const html = homeWith({ phase: "loaded", status: "no-credential", relations: {} });
    expect(card(html, 102)).toContain("沒有憑證，讀不到關係");
    expect(card(html, 107)).toContain("沒有憑證，讀不到關係");
  });

  it("整個請求失敗：每一筆都當 unreadable", () => {
    const html = homeWith({ phase: "failed", reason: "502 bad" });
    expect(card(html, 102)).toContain("關係讀不到");
    expect(card(html, 107)).toContain("關係讀不到");
  });

  it("沒給 relations 時不畫關係區", () => {
    const html = renderToStaticMarkup(
      <TestShell>
        <Home tasks={tasks} />
      </TestShell>,
    );
    expect(html).not.toContain("relation-notice");
  });
});

describe("loadRelations", () => {
  const res = (body: string, status = 200): typeof fetch => (async () => new Response(body, { status })) as typeof fetch;

  it("成功：保留最上層 status", async () => {
    const s = await loadRelations(res(JSON.stringify({ status: "no-credential", relations: {} })));
    expect(s).toEqual({ phase: "loaded", status: "no-credential", relations: {} });
  });
  it("502、網路斷掉、不是 JSON、形狀不對：都是 failed", async () => {
    expect((await loadRelations(res("bad", 502))).phase).toBe("failed");
    expect((await loadRelations((async () => { throw new Error("down"); }) as typeof fetch)).phase).toBe("failed");
    expect((await loadRelations(res("<html>"))).phase).toBe("failed");
    expect((await loadRelations(res(JSON.stringify({ relations: {} })))).phase).toBe("failed");
  });
});

describe("新檔案沒有 <button>", () => {
  it("relations/ 底下的原始碼", () => {
    const dir = join(import.meta.dirname, "relations");
    for (const f of readdirSync(dir).filter((x) => /\.tsx?$/.test(x) && !/\.test\./.test(x))) {
      expect(readFileSync(join(dir, f), "utf8")).not.toMatch(/<button[\s>/]/i);
    }
  });
});

describe("一站的資訊（seed 模式）", async () => {
  const { tasks } = await loadSeed();
  const task = (n: number): Task => tasks.find((t) => t.number === n)!;
  const panel = (n: number, station: string): string => {
    const t = task(n);
    return renderToStaticMarkup(
      <TestShell>
        <StationPanel station={t.line.stations.find((s) => s.station === station)!} pulls={t.pulls} />
      </TestShell>,
    );
  };

  it("沒走過的站：看得到說明", () => {
    const html = panel(102, "規格");
    expect(html).toContain("沒走過");
    expect(html).toContain("跳過了規格關卡");
  });

  it("實作站：看得到 PR 編號、分支、狀態、CI 狀態", () => {
    const html = panel(107, "實作");
    expect(html).toContain("#201");
    expect(html).toContain("task/107");
    expect(html).toContain("開著");
    expect(html).toContain("跑著");
  });

  it("動作紀錄是「沒有」時標「沒有動作紀錄」", () => {
    expect(panel(107, "實作")).toContain("沒有動作紀錄");
  });

  it("證據區不點就看得到截圖：details 是展開的，img 指向證據路徑", () => {
    const html = panel(110, "驗證");
    expect(html).toMatch(/<details open/);
    expect(html).toContain('<img src="/api/pulls/203/evidence/shot.png"');
  });

  it("留言全文與推定標記", () => {
    const html = panel(104, "分辨");
    expect(html).toContain("請問是哪一張報表、哪一天的資料？");
    expect(html).toContain("推定");
  });
});

describe("任務內文不執行", () => {
  it("留言含 <script> 與外部 <img>：面板裡沒有 script 元素，也沒有外部 img", async () => {
    const { tasks } = await loadSeed();
    const t = structuredClone(tasks.find((x) => x.number === 104)!);
    const view = t.line.stations.find((s) => s.station === "分辨")!;
    view.comments[0]!.body = '<script>alert(1)</script>\n\n<img src="https://evil.example/a.png">\n\n![x](https://evil.example/b.png)';
    const html = renderToStaticMarkup(
      <TestShell>
        <StationPanel station={view} pulls={[]} />
      </TestShell>,
    );
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/<img/i);
    // 原始 HTML 只會變成跳脫過的文字，不會變成有 src 的元素。
    expect(html).not.toMatch(/src="https?:/);
    expect(html).toContain("&lt;script&gt;");
  });
});
