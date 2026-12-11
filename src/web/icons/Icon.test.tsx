import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Icon } from "./Icon.tsx";
import { BoxIcon, Done, Help, SeverityUnrated } from "./index.ts";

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
  it("待補充是圈起來的 i，不是問號；還沒分級與說明仍是問號", () => {
    const html = (c: typeof Done) => renderToStaticMarkup(<Icon of={c} />);
    expect(html(BoxIcon.待補充)).toContain("tabler-icon-info-circle");
    expect(html(BoxIcon.待補充)).not.toContain("tabler-icon-help-circle");
    expect(html(SeverityUnrated)).toContain("tabler-icon-help-circle");
    expect(html(Help)).toContain("tabler-icon-help-circle");
  });
});
