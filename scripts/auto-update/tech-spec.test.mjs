import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const spec = readFileSync(new URL("../../docs/tech-spec.md", import.meta.url), "utf8");

function section(title) {
  const start = spec.indexOf(`## ${title}`);
  expect(start).toBeGreaterThanOrEqual(0);
  const rest = spec.slice(start + 3);
  const next = rest.search(/\n## /);
  return next === -1 ? rest : rest.slice(0, next);
}

describe("技術規格「部署」", () => {
  const deploy = section("部署");

  it("不再寫舊的指令", () => {
    expect(deploy).not.toContain("npm run build && npm start");
  });

  it("寫出服務與排程", () => {
    expect(deploy).toContain("factory-console");
    expect(deploy).toContain("factory-console-update");
    expect(deploy).toContain("auto-update");
  });

  it("保留生產密鑰的那一句", () => {
    expect(deploy).toContain("生產的密鑰由生產部署那一邊注入，工人讀不到");
  });
});

describe("技術規格「目錄結構」", () => {
  const dirs = section("目錄結構");

  it("列出 scripts/auto-update/ 與 deploy/", () => {
    expect(dirs).toContain("| `scripts/auto-update/` |");
    expect(dirs).toContain("| `deploy/` |");
  });
});
