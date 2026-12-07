import { describe, expect, it } from "vitest";
import { navModel } from "./navModel.ts";

describe("navModel", () => {
  it("home：首頁亮，沒有麵包屑", () => {
    expect(navModel({ page: "home" })).toEqual({ current: "home", crumbs: [] });
  });

  it("specs：規格列表亮，沒有麵包屑", () => {
    expect(navModel({ page: "specs" })).toEqual({ current: "specs", crumbs: [] });
  });

  it("spec：規格列表亮，三段，只有最後一段沒有網址", () => {
    const v = navModel({ page: "spec", name: "alpha" });
    expect(v.current).toBe("specs");
    expect(v.crumbs).toEqual([
      { label: "首頁", href: "#/" },
      { label: "規格列表", href: "#/specs" },
      { label: "alpha", href: null },
    ]);
  });

  it("task：沒有亮的格，兩段，最後一段是 #編號", () => {
    const v = navModel({ page: "task", number: 12, raw: "12" });
    expect(v.current).toBeNull();
    expect(v.crumbs).toEqual([
      { label: "首頁", href: "#/" },
      { label: "#12", href: null },
    ]);
  });

  it("task：編號不是正整數時最後一段寫原字", () => {
    const v = navModel({ page: "task", number: null, raw: "abc" });
    expect(v.current).toBeNull();
    expect(v.crumbs).toHaveLength(2);
    expect(v.crumbs[1]).toEqual({ label: "#abc", href: null });
  });

  it("名稱很長時原字不被截斷", () => {
    const name = "很長的規格名稱-".repeat(40);
    const v = navModel({ page: "spec", name });
    expect(v.crumbs[2]?.label).toBe(name);
  });
});
