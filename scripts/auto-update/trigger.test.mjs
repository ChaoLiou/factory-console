import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

describe(".path 單元範本", () => {
  const unit = read("../../deploy/factory-console-update.path");

  it("有 PathChanged，指向觸發檔", () => {
    expect(unit).toContain("PathChanged=");
    expect(unit).toContain(".factory/deploy/request");
  });

  it("附說明要換成自己的工廠目錄，並掛 default.target", () => {
    expect(unit).toContain("工廠目錄");
    expect(unit).toContain("default.target");
  });
});

describe("service 範本的 AUTO_UPDATE_FACTORY", () => {
  const unit = read("../../deploy/factory-console-update.service");

  it("有 Environment=AUTO_UPDATE_FACTORY= 一行", () => {
    expect(unit).toMatch(/^Environment=AUTO_UPDATE_FACTORY=/m);
  });

  it("附說明要廠主改成自己的工廠目錄", () => {
    const lines = unit.split("\n");
    const i = lines.findIndex((l) => l.startsWith("Environment=AUTO_UPDATE_FACTORY="));
    expect(i).toBeGreaterThan(0);
    expect(lines[i - 1]).toMatch(/^#/);
    expect(lines[i - 1]).toContain("工廠目錄");
  });
});

describe("run.mjs 不讀觸發檔", () => {
  it("原始碼不含 deploy/request", () => {
    expect(read("./run.mjs")).not.toContain("deploy/request");
  });

  it("realDeps 沒有任何讀觸發檔的函式", async () => {
    const { realDeps, loadConfig } = await import("./run.mjs");
    const deps = realDeps(loadConfig({}, "/tmp/h"));
    const names = Object.values(deps)
      .filter((v) => v && typeof v === "object")
      .flatMap((v) => Object.keys(v));
    expect(names.filter((n) => /request|trigger/i.test(n))).toEqual([]);
  });
});

describe("deploy/README.md 觸發", () => {
  const readme = read("../../deploy/README.md");
  const start = readme.indexOf("## 觸發");

  it("有「觸發」一節", () => {
    expect(start).toBeGreaterThanOrEqual(0);
  });

  const rest = readme.slice(start + 3);
  const next = rest.search(/\n## /);
  const sec = start < 0 ? "" : next === -1 ? rest : rest.slice(0, next);

  it("寫出建目錄、改路徑、啟用 .path、安裝後檢查", () => {
    expect(sec).toContain(".factory/deploy/");
    expect(sec).toContain("AUTO_UPDATE_FACTORY");
    expect(sec).toContain(".path");
    expect(sec).toContain("systemctl --user enable --now factory-console-update.path");
    expect(sec).toContain("status.json");
    expect(sec).toContain("journal");
    expect(sec).toContain("`at`");
  });
});
