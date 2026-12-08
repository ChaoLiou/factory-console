import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Icon } from "./Icon.tsx";
import { BoxIcon, Done } from "./index.ts";

describe("Icon", () => {
  it("沒有 label：裝飾用，aria-hidden，16 × 16", () => {
    const html = renderToStaticMarkup(<Icon of={Done} />);
    expect(html).toContain("<svg");
    expect(html).toContain("tabler-icon");
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('width="16"');
    expect(html).toContain('height="16"');
    expect(html).not.toContain("role=");
  });
  it("有 label：role=img 加 aria-label，沒有 aria-hidden", () => {
    const html = renderToStaticMarkup(<Icon of={Done} label="成功" />);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="成功"');
    expect(html).not.toContain("aria-hidden");
  });
  it("size 改變 width 與 height", () => {
    expect(renderToStaticMarkup(<Icon of={Done} size={20} />)).toContain('width="20"');
  });
  it("十六個框都有圖示", () => {
    expect(Object.keys(BoxIcon)).toHaveLength(16);
  });
});
