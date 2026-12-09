import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TestShell } from "../testing.tsx";
import { DispatchView } from "./DispatchButton.tsx";

const render = (el: ReactNode): string => renderToStaticMarkup(<TestShell>{el}</TestShell>);

const done = {
  running: false,
  jobs: [{ issue: 7, label: "fac-ready", skill: "fac-implement" }],
  others: ["#9     fac-in-pr              已經派過了，跳過。fac-review"],
  stdout: "",
  stderr: "boom",
};

describe("DispatchView", () => {
  it("正在跑時按鈕是關掉的", () => {
    const html = render(<DispatchView run={{ ...done, running: true }} onRun={() => {}} />);
    expect(html).toMatch(/<button[^>]*disabled/);
  });

  it("沒在跑時按鈕開著", () => {
    const html = render(<DispatchView run={{ ...done, running: false }} onRun={() => {}} />);
    expect(html).not.toMatch(/<button[^>]*disabled/);
  });

  it("跑完顯示派工清單、其他行與錯誤輸出", () => {
    const html = render(<DispatchView run={done} onRun={() => {}} />);
    expect(html).toMatch(/fac-ready <svg[^>]*tabler-icon-arrow-right[^>]*>[\s\S]*?<\/svg> fac-implement/);
    expect(html).toContain("已經派過了，跳過");
    expect(html).toContain("boom");
  });

  it("送出失敗時把原因顯示出來", () => {
    const html = render(<DispatchView run={null} error="預覽不跑派工" onRun={() => {}} />);
    expect(html).toContain("預覽不跑派工");
  });
});
