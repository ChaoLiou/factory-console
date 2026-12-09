import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DOC_STALE, type SpecFeature } from "../../shared/model.ts";
import { TestShell } from "../testing.tsx";
import { ApprovalBar, GATES, GATE_LABEL, approvableGate, gateRequest, gateStates, isDocStale } from "./ApprovalBar.tsx";
import { SpecEditor, lineDiff } from "./SpecEditor.tsx";
import { SpecView } from "./SpecPage.tsx";

type Approvals = Record<"requirements" | "design" | "tasks", { generated: boolean; approved: boolean }>;

function feature(opts: { issue?: number | null; approvals?: Approvals; files?: SpecFeature["files"] } = {}): SpecFeature {
  const approvals: Approvals = opts.approvals ?? {
    requirements: { generated: true, approved: true },
    design: { generated: true, approved: false },
    tasks: { generated: false, approved: false },
  };
  const issue = opts.issue === undefined ? 2 : opts.issue;
  return {
    name: "console",
    issue,
    spec_json: {
      content: JSON.stringify({ feature_name: "console", ...(issue === null ? {} : { issue }), phase: "design-generated", approvals }),
      sha: "sj",
    },
    files: opts.files ?? {
      "requirements.md": { content: "REQ-TEXT", sha: "s1" },
      "design.md": { content: "DESIGN-FULL-TEXT", sha: "s2" },
      "tasks.md": { content: "TASKS-TEXT", sha: "s3" },
    },
  };
}

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(createElement(TestShell, null, el));

describe("approvableGate", () => {
  it("generated true、approved false，而且前一道 approved 的那一道", () => {
    expect(approvableGate(feature())).toBe("design");
  });

  it("前一道沒核准，這一道不算", () => {
    const f = feature({
      approvals: {
        requirements: { generated: true, approved: false },
        design: { generated: true, approved: false },
        tasks: { generated: false, approved: false },
      },
    });
    expect(approvableGate(f)).toBe("requirements");
    const g = feature({
      approvals: {
        requirements: { generated: false, approved: false },
        design: { generated: true, approved: false },
        tasks: { generated: false, approved: false },
      },
    });
    expect(approvableGate(g)).toBeNull();
  });

  it("三道都核准了就沒有", () => {
    const t = { generated: true, approved: true };
    expect(approvableGate(feature({ approvals: { requirements: t, design: t, tasks: t } }))).toBeNull();
  });

  it("spec.json 讀不懂就沒有", () => {
    const f = feature();
    f.spec_json.content = "{壞掉";
    expect(approvableGate(f)).toBeNull();
  });
});

describe("核准與退回的請求", () => {
  it("帶 spec.json 的 sha，也帶畫面上那一道文件的 sha", () => {
    expect(gateRequest(feature(), "design", "approve", "")).toEqual({ gate: "design", sha: "sj", doc_sha: "s2" });
    expect(gateRequest(feature(), "design", "return", "不夠")).toEqual({
      gate: "design",
      sha: "sj",
      doc_sha: "s2",
      reason: "不夠",
    });
  });

  it("文件已經改過的失敗要重新載入，其他失敗不用", () => {
    expect(isDocStale({ ok: false, error: DOC_STALE })).toBe(true);
    expect(isDocStale({ ok: false, error: "別的錯" })).toBe(false);
    expect(isDocStale({ ok: true, url: "u" })).toBe(false);
  });
});

describe("ApprovalBar", () => {
  it("按鈕旁顯示那一道的全文，核准與退回都在", () => {
    const out = html(createElement(ApprovalBar, { feature: feature(), onDone: () => {} }));
    expect(out).toContain("DESIGN-FULL-TEXT");
    expect(out).toContain("核准");
    expect(out).toContain("退回");
  });

  it("全文載入失敗不顯示任何按鈕", () => {
    const out = html(
      createElement(ApprovalBar, {
        feature: feature({ files: { "requirements.md": { content: "r", sha: "x" } } }),
        onDone: () => {},
      }),
    );
    expect(out).toContain("全文載入失敗");
    expect(out.replace(/<button[^>]*help-button[^>]*>[\s\S]*?<\/button>/g, "")).not.toContain("<button");
  });

  it("退回原因是空的時，退回按鈕是關的；核准按鈕不受影響", () => {
    const out = html(createElement(ApprovalBar, { feature: feature(), onDone: () => {} }));
    const buttons = out.match(/<button[^>]*>.*?<\/button>/g) ?? [];
    const ret = buttons.find((b) => b.includes("退回"));
    const app = buttons.find((b) => b.includes("核准"));
    expect(ret).toContain("disabled");
    expect(app).not.toContain("disabled");
  });

  it("沒有來源任務不顯示退回，核准照樣顯示", () => {
    const out = html(createElement(ApprovalBar, { feature: feature({ issue: null }), onDone: () => {} }));
    expect(out).not.toContain("退回");
    expect(out).toContain("核准");
  });

  it("沒有等核准的那一道就什麼都不畫", () => {
    const t = { generated: true, approved: true };
    const out = html(
      createElement(ApprovalBar, { feature: feature({ approvals: { requirements: t, design: t, tasks: t } }), onDone: () => {} }),
    );
    expect(out).toBe("");
  });

  it("全文用純文字畫，不開 HTML", () => {
    const f = feature();
    f.files["design.md"] = { content: "<script>alert(1)</script>", sha: "s2" };
    const out = html(createElement(ApprovalBar, { feature: f, onDone: () => {} }));
    expect(out).not.toContain("<script>");
    expect(out).toContain("&lt;script&gt;");
  });
});

describe("lineDiff", () => {
  it("相同的行標 same，只在左邊的標 del，只在右邊的標 add", () => {
    expect(lineDiff("a\nb\nc", "a\nx\nc")).toEqual([
      { kind: "same", text: "a" },
      { kind: "del", text: "b" },
      { kind: "add", text: "x" },
      { kind: "same", text: "c" },
    ]);
  });

  it("兩邊一樣就全是 same", () => {
    expect(lineDiff("a\nb", "a\nb").every((l) => l.kind === "same")).toBe(true);
  });

  it("多一行與少一行", () => {
    expect(lineDiff("a", "a\nb")).toEqual([
      { kind: "same", text: "a" },
      { kind: "add", text: "b" },
    ]);
    expect(lineDiff("a\nb", "a")).toEqual([
      { kind: "same", text: "a" },
      { kind: "del", text: "b" },
    ]);
  });
});

describe("SpecEditor", () => {
  it("編輯框一開始是打開時的內容", () => {
    const out = html(createElement(SpecEditor, { feature: feature(), file: "design.md", onSaved: () => {} }));
    expect(out).toContain("<textarea");
    expect(out).toContain("DESIGN-FULL-TEXT");
  });

  it("原始碼裡沒有任何路徑讓它送 spec.json", () => {
    const src = readFileSync(new URL("./SpecEditor.tsx", import.meta.url), "utf8");
    expect(src).not.toMatch(/files\/spec\.json/);
  });
});

describe("SpecView", () => {
  it("顯示三道各自的已產出與已核准，值是帶文字替代的 Done 圖示／—", () => {
    const out = html(createElement(SpecView, { feature: feature(), reload: () => {} }));
    for (const g of ["需求", "設計", "拆單"]) expect(out).toContain(g);
    for (const h of ["步驟", "已產出", "已核准"]) expect(out).toContain(h);
    expect(out).not.toContain("✓");
    expect(out).toMatch(/<svg[^>]*role="img"[^>]*aria-label="已產出"|<svg[^>]*aria-label="已產出"[^>]*role="img"/);
    expect(out).toContain("tabler-icon-check");
    expect(out).toContain("—");
    expect(out).not.toMatch(/>(true|false)</);
    expect(out).toContain("待核准");
  });

  it("畫面用新詞，送出的請求與 spec.json 欄位仍是原值", () => {
    expect(GATES).toEqual(["requirements", "design", "tasks"]);
    expect(GATE_LABEL).toEqual({ requirements: "需求", design: "設計", tasks: "拆單" });
    expect(gateRequest(feature(), "tasks", "approve", "").gate).toBe("tasks");
    expect(gateStates(feature())).toHaveProperty("requirements.generated", true);
  });

  it("spec.json 唯讀：只有 pre，沒有編輯框指向它", () => {
    const out = html(createElement(SpecView, { feature: feature(), reload: () => {} }));
    expect(out).toContain("spec.json");
    expect(out).not.toMatch(/data-file="spec\.json"[^>]*>\s*<textarea/);
  });

  it("spec.json 沒有 issue 時標「找不到來源任務」", () => {
    const out = html(createElement(SpecView, { feature: feature({ issue: null }), reload: () => {} }));
    expect(out).toContain("找不到來源任務");
  });

  it("三道核准表、按鈕都是 Mantine 的元件", () => {
    const out = html(createElement(SpecView, { feature: feature(), reload: () => {} }));
    expect(out).toContain("mantine-Table-table");
    expect(out).toContain("mantine-Button-root");
  });

  it("三份文件預設顯示排版，不是編輯框；每份旁邊有「編輯」", () => {
    const f = feature({
      files: {
        "requirements.md": { content: "# 需求標題\n\n- 項目甲", sha: "s1" },
        "design.md": { content: "## 設計標題", sha: "s2" },
        "tasks.md": { content: "### 任務標題", sha: "s3" },
      },
    });
    const out = html(createElement(SpecView, { feature: f, reload: () => {} }));
    expect(out).toMatch(/<h1>需求標題<\/h1>/);
    expect(out).toMatch(/<li>項目甲<\/li>/);
    expect(out).toMatch(/<h2>設計標題<\/h2>/);
    expect(out).toMatch(/<h3>任務標題<\/h3>/);
    expect(out).not.toContain('data-file="requirements.md"');
    expect((out.match(/>編輯</g) ?? []).length).toBe(3);
  });

  it("有 issue 時不標", () => {
    const out = html(createElement(SpecView, { feature: feature(), reload: () => {} }));
    expect(out).not.toContain("找不到來源任務");
    expect(out).toContain("#2");
  });
});
