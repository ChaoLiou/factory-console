import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// 原始碼掃描：src/web/ 不准直接寫預設控件。要用 Mantine 的元件。
// 例外：Text 輸出的 Markdown 內文與 <details>（兩者都不在禁止的清單上）。
export const FORBIDDEN = ["button", "input", "textarea", "select", "table", "ul", "ol"] as const;

// 還沒換的檔案。它們屬於 U5（Waiting、StationPanel）與 U7（SpecIndex），不在 U6 的範圍。
// 那兩筆換完之後，這張表要清空。
export const PENDING_OTHER_TASKS: Record<string, string[]> = {
  "Waiting.tsx": ["ul"],
  "line/StationPanel.tsx": ["ul"],
  "specs/SpecIndex.tsx": ["ul"],
};

const WEB = import.meta.dirname;

function sources(dir: string, base = ""): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const rel = base === "" ? e.name : `${base}/${e.name}`;
    if (e.isDirectory()) return sources(join(dir, e.name), rel);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [rel] : [];
  });
}

export function findForbidden(files: Record<string, string>, pending: Record<string, string[]> = {}): string[] {
  const out: string[] = [];
  for (const [file, text] of Object.entries(files)) {
    for (const tag of FORBIDDEN) {
      if (new RegExp(`<${tag}[\\s>/]`).test(text) && !(pending[file] ?? []).includes(tag)) out.push(`${file} 直接寫了 <${tag}>`);
    }
  }
  return out;
}

describe("6.2 沒有預設控件", () => {
  const files = Object.fromEntries(sources(WEB).map((f) => [f, readFileSync(join(WEB, f), "utf8")]));

  it("src/web/ 沒有直接寫預設控件", () => {
    expect(findForbidden(files, PENDING_OTHER_TASKS)).toEqual([]);
  });

  it("故意加一個 <button> 時會失敗", () => {
    expect(findForbidden({ "actions/Merge.tsx": "const x = <Button>x</Button>;" })).toEqual([]);
    expect(findForbidden({ "actions/Merge.tsx": 'const x = <button type="button">x</button>;' })).toEqual([
      "actions/Merge.tsx 直接寫了 <button>",
    ]);
  });

  it("暫時放行的表只放 U5、U7 的檔案，沒有 actions 或 dispatch", () => {
    expect(Object.keys(PENDING_OTHER_TASKS).some((f) => f.startsWith("actions/") || f.startsWith("dispatch/"))).toBe(false);
  });
});
