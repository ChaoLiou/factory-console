import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MantineProvider } from "@mantine/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Route } from "../route.ts";
import { NavBar } from "./NavBar.tsx";

const routes: Route[] = [
  { page: "home" },
  { page: "specs" },
  { page: "spec", name: "alpha" },
  { page: "task", number: 7, raw: "7" },
  { page: "task", number: null, raw: "abc" },
];

const html = (r: Route): string =>
  renderToStaticMarkup(
    <MantineProvider>
      <NavBar route={r} />
    </MantineProvider>,
  );
const mainNav = (s: string): string => /<nav aria-label="主導覽"[^>]*>.*?<\/nav>/s.exec(s)?.[0] ?? "";
const count = (s: string, re: RegExp): number => s.match(re)?.length ?? 0;

describe("NavBar", () => {
  it("主導覽恰好兩個連結：#/ 與 #/specs，文字固定", () => {
    for (const r of routes) {
      const m = mainNav(html(r));
      expect(count(m, /<a /g)).toBe(2);
      expect(m).toMatch(/<a [^>]*href="#\/"[^>]*>首頁<\/a>/);
      expect(m).toMatch(/<a [^>]*href="#\/specs"[^>]*>規格列表<\/a>/);
    }
  });

  it("任一路由下最多一個 aria-current=page", () => {
    for (const r of routes) {
      expect(count(html(r), /aria-current="page"/g)).toBeLessThanOrEqual(1);
    }
  });

  it("首頁亮首頁、規格內頁亮規格列表", () => {
    expect(mainNav(html({ page: "home" }))).toMatch(/aria-current="page"[^>]*>首頁/);
    expect(mainNav(html({ page: "spec", name: "a" }))).toMatch(/aria-current="page"[^>]*>規格列表/);
  });

  it("task 路由下主導覽裡沒有 aria-current", () => {
    expect(mainNav(html({ page: "task", number: 7, raw: "7" }))).not.toContain("aria-current");
  });

  it("輸出裡沒有 button", () => {
    for (const r of routes) expect(html(r)).not.toContain("<button");
  });

  it("crumbs 為空時不畫麵包屑", () => {
    expect(html({ page: "home" })).not.toContain("麵包屑");
    expect(html({ page: "specs" })).not.toContain("麵包屑");
  });

  it("麵包屑是有序清單，除最後一段都是連結", () => {
    const s = html({ page: "spec", name: "alpha" });
    const m = /<nav aria-label="麵包屑"[^>]*>.*?<\/nav>/s.exec(s)?.[0] ?? "";
    expect(m).toContain("<ol");
    expect(count(m, /<li/g)).toBe(3);
    expect(count(m, /<a /g)).toBe(2);
    expect(m).not.toMatch(/<a [^>]*>alpha<\/a>/);
    expect(m).toContain("alpha");
  });

  it("styles.css 的導覽與麵包屑規則含 flex-wrap: wrap 與 overflow-wrap", () => {
    const css = readFileSync(join(import.meta.dirname, "..", "styles.css"), "utf8");
    for (const sel of [".main-nav", ".breadcrumb"]) {
      const block = new RegExp(`${sel.replace(".", "\\.")}\\s*\\{[^}]*\\}`).exec(css)?.[0] ?? "";
      expect(block, sel).toContain("flex-wrap: wrap");
    }
    const crumb = /\.breadcrumb[^{]*\{[^}]*overflow-wrap[^}]*\}/.test(css);
    expect(crumb).toBe(true);
    expect(/\.main-nav[^{]*\{[^}]*overflow-wrap[^}]*\}/.test(css)).toBe(true);
  });
});
