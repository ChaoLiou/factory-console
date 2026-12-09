import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const WEB = dirname(fileURLToPath(import.meta.url));

function sources(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...sources(p));
    else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.(ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out;
}

// 註解不算：先拿掉區塊註解、JSX 註解與行尾的 // 註解。
function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .map((l) => l.replace(/(^|\s)\/\/.*$/, "$1"))
    .join("\n");
}

describe("畫面用字：「等廠主」已換成「待決定」", () => {
  it("src/web/ 非測試檔案的字串不含「等廠主」（註解不算）", () => {
    const files = sources(WEB);
    expect(files.length).toBeGreaterThan(10);
    // 唯一的例外：描述動作，且要與 .factory/dispatch.py 一字不差。
    const EXEMPT = "待決定：不處理，等廠主關掉任務";
    const hits = files.filter((f) =>
      stripComments(readFileSync(f, "utf8")).split(EXEMPT).join("").includes("等廠主"),
    );
    expect(hits).toEqual([]);
  });
});
