import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Home } from "../Home.tsx";
import { parseRoute } from "../route.ts";
import { Shell } from "../Shell.tsx";
import { TestShell } from "../testing.tsx";
import { SpecList } from "./SpecIndex.tsx";

describe("規格頁的入口", () => {
  it("首頁經 Shell 的主導覽連到規格列表；內容區沒有單獨的 <nav aria-label=\"規格\">", () => {
    const html = renderToStaticMarkup(
      <TestShell>
        <Shell info={{ repo: "seed/example", has_credential: false } as never} route={{ page: "home" }}>
          <Home tasks={[]} />
        </Shell>
      </TestShell>,
    );
    expect(html).toMatch(/<nav aria-label="主導覽"[^>]*>.*?href="#\/specs".*?<\/nav>/s);
    expect(html).not.toContain('aria-label="規格"');
    const alone = renderToStaticMarkup(
      <TestShell>
        <Home tasks={[]} />
      </TestShell>,
    );
    expect(alone).not.toContain('aria-label="規格"');
    expect(alone).not.toContain('href="#/specs"');
  });

  it("路由：空、列表、單一功能、編碼過的名稱", () => {
    expect(parseRoute("")).toEqual({ page: "home" });
    expect(parseRoute("#/")).toEqual({ page: "home" });
    expect(parseRoute("#/specs")).toEqual({ page: "specs" });
    expect(parseRoute("#/specs/console-ui")).toEqual({ page: "spec", name: "console-ui" });
    expect(parseRoute("#/specs/a%20b")).toEqual({ page: "spec", name: "a b" });
    expect(parseRoute("#/nope")).toEqual({ page: "home" });
  });

  it("列表每個功能連到它的規格頁，並寫來源任務", () => {
    const html = renderToStaticMarkup(
      <TestShell>
        <SpecList specs={[{ name: "console-ui", issue: 20, phase: "design-generated" }, { name: "x y", issue: null, phase: null }]} />
      </TestShell>,
    );
    expect(html).toContain('href="#/specs/console-ui"');
    expect(html).toContain('href="#/specs/x%20y"');
    expect(html).toContain("#20");
  });

  it("沒有任何功能時寫沒有", () => {
    expect(renderToStaticMarkup(<SpecList specs={[]} />)).toContain("沒有規格");
  });
});
