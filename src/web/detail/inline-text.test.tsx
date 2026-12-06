// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { InlineText, parseInline, type Inline } from "./inline-text.tsx";

const t = (text: string): Inline => ({ kind: "text", text });
const b = (...children: Inline[]): Inline => ({ kind: "bold", children });
const c = (text: string): Inline => ({ kind: "code", text });

// 把片段接回原字串：成功轉換的標記補回去。
function rebuild(parts: Inline[]): string {
  return parts
    .map((p) => (p.kind === "text" ? p.text : p.kind === "code" ? `\`${p.text}\`` : `**${rebuild(p.children)}**`))
    .join("");
}

describe("parseInline", () => {
  it("單組粗體", () => {
    expect(parseInline("甲**乙**丙")).toEqual([t("甲"), b(t("乙")), t("丙")]);
  });
  it("單組程式碼", () => {
    expect(parseInline("用 `npm test` 跑")).toEqual([t("用 "), c("npm test"), t(" 跑")]);
  });
  it("多組混合，全部都轉", () => {
    expect(parseInline("**a**`b`**c**`d`")).toEqual([b(t("a")), c("b"), b(t("c")), c("d")]);
  });
  it("粗體裡有程式碼", () => {
    expect(parseInline("**跑 `x` 吧**")).toEqual([b(t("跑 "), c("x"), t(" 吧"))]);
  });
  it("程式碼裡有 ** 不再解析", () => {
    expect(parseInline("`a**b**c`")).toEqual([c("a**b**c")]);
  });
  it("沒成對的 **", () => {
    expect(parseInline("甲**乙")).toEqual([t("甲**乙")]);
  });
  it("沒成對的反引號", () => {
    expect(parseInline("甲`乙")).toEqual([t("甲`乙")]);
  });
  it("粗體結尾前有一個沒成對的反引號，粗體照成立", () => {
    expect(parseInline("**a`b**")).toEqual([b(t("a`b"))]);
  });
  it("**** 與連著的反引號當一般字", () => {
    expect(parseInline("****")).toEqual([t("****")]);
    expect(parseInline("``")).toEqual([t("``")]);
  });
  it("空字串回空清單", () => {
    expect(parseInline("")).toEqual([]);
  });
  it("無標記回一個逐字相同的一般字片段", () => {
    expect(parseInline("人說對不對")).toEqual([t("人說對不對")]);
  });
  it("<script>、<b>、&amp; 是一般字", () => {
    expect(parseInline("<script>x</script><b>y</b>&amp;")).toEqual([t("<script>x</script><b>y</b>&amp;")]);
  });
  it("非標記的字一個都不少、順序不變", () => {
    for (const s of ["甲**乙**丙`丁`戊", "**a`b**", "x**y", "`a**b`**", "***三***", "****a", "a``b", "**跑 `x` 吧**後", ""]) {
      const parts = parseInline(s);
      expect(rebuild(parts)).toBe(s);
    }
  });
});

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(() => {
  document.body.innerHTML = "";
});

async function render(text: string): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => {
    root.render(<InlineText text={text} />);
  });
  return host;
}

describe("InlineText", () => {
  it("畫出 strong 與 code，畫面文字沒有 ** 與反引號", async () => {
    const host = await render("**它不是人。** 其餘 `x`");
    expect(host.querySelector("strong")?.textContent).toBe("它不是人。");
    expect(host.querySelector("code")?.textContent).toBe("x");
    expect(host.textContent).not.toContain("*");
    expect(host.textContent).not.toContain("`");
  });
  it("<script> 的文字出現在畫面，DOM 裡沒有 script 元素", async () => {
    const host = await render("<script>alert(1)</script><b>y</b>");
    expect(host.textContent).toBe("<script>alert(1)</script><b>y</b>");
    expect(host.querySelector("script")).toBeNull();
    expect(host.querySelector("b")).toBeNull();
  });
  it("元素不帶 style", async () => {
    const host = await render("**a**`b`");
    expect(host.querySelectorAll("[style]")).toHaveLength(0);
  });
});

describe("src/web 不用 HTML 插入", () => {
  it("原始碼裡找不到 dangerouslySetInnerHTML 與 innerHTML", () => {
    const root = resolve(import.meta.dirname, "..");
    const hits: string[] = [];
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(tsx?|jsx?)$/.test(name) && !/\.test\.tsx?$/.test(name)) {
          const src = readFileSync(p, "utf8");
          if (/dangerouslySetInnerHTML|innerHTML/.test(src)) hits.push(p);
        }
      }
    };
    walk(root);
    expect(hits).toEqual([]);
  });
});
