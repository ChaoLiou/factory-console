import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Console } from "../../shared/model.ts";
import { Home } from "../Home.tsx";
import { parseRoute } from "../route.ts";
import { SpecList } from "./SpecIndex.tsx";

const info: Console = { repo: "seed/example", source: "seed", has_credential: false } as Console;

describe("規格頁的入口", () => {
  it("首頁有連到規格列表的連結", () => {
    const html = renderToStaticMarkup(<Home info={info} tasks={[]} />);
    expect(html).toContain('href="#/specs"');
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
      <SpecList specs={[{ name: "console-ui", issue: 20, phase: "design-generated" }, { name: "x y", issue: null, phase: null }]} />,
    );
    expect(html).toContain('href="#/specs/console-ui"');
    expect(html).toContain('href="#/specs/x%20y"');
    expect(html).toContain("#20");
  });

  it("沒有任何功能時寫沒有", () => {
    expect(renderToStaticMarkup(<SpecList specs={[]} />)).toContain("沒有規格");
  });
});
