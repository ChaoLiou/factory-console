import { afterEach, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig } from "./config.ts";

const dirs: string[] = [];
function tmp(): string {
  const d = mkdtempSync(join(tmpdir(), "cfg-"));
  dirs.push(d);
  return d;
}
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

function factoryWithOrigin(origin: string | null): string {
  const root = tmp();
  mkdirSync(join(root, ".factory"));
  writeFileSync(join(root, ".factory", "manifest.json"), "{}");
  execFileSync("git", ["init", "-q"], { cwd: root });
  if (origin) execFileSync("git", ["remote", "add", "origin", origin], { cwd: root });
  return root;
}

describe("loadConfig lan", () => {
  const base = { repo: "a/b", local_path: "/x" };
  const lan = (env: Record<string, string>, raw: Record<string, unknown> = {}) =>
    loadConfig({ root: "/x", env, raw: { ...base, ...raw } as never }).lan;

  it("預設關", () => expect(lan({})).toBe(false));
  it("CONSOLE_LAN=1 才開", () => expect(lan({ CONSOLE_LAN: "1" })).toBe(true));
  it("設定檔 lan: true 才開", () => expect(lan({}, { lan: true })).toBe(true));
  it.each(["true", "0", "yes", "", " 1"])("環境變數 %j 當關", (v) => expect(lan({ CONSOLE_LAN: v })).toBe(false));
  it.each(["true", 1, "1", null])("設定檔 lan: %j 當關", (v) => expect(lan({}, { lan: v })).toBe(false));
  it("seed 模式一律關", () => {
    expect(lan({ CONSOLE_SOURCE: "seed", CONSOLE_LAN: "1" })).toBe(false);
    expect(lan({ CONSOLE_SOURCE: "seed" }, { lan: true })).toBe(false);
    expect(lan({ CONSOLE_LAN: "1" }, { source: "seed" })).toBe(false);
  });
});

describe("loadConfig lan_pairing", () => {
  const base = { repo: "a/b", local_path: "/x" };
  const pairing = (env: Record<string, string>, raw: Record<string, unknown> = {}) =>
    loadConfig({ root: "/x", env, raw: { ...base, ...raw } as never }).lan_pairing;
  const lanOn = { CONSOLE_LAN: "1" };

  it("沒設得 true", () => expect(pairing(lanOn)).toBe(true));
  it("設定檔 true 得 true", () => expect(pairing(lanOn, { lan_pairing: true })).toBe(true));
  it.each(["false", 0, "0", null, ""])("設定檔 lan_pairing: %j 當要配對", (v) =>
    expect(pairing(lanOn, { lan_pairing: v })).toBe(true));
  it.each(["false", "", "1", " 0", "off"])("環境變數 %j 當要配對", (v) =>
    expect(pairing({ ...lanOn, CONSOLE_LAN_PAIRING: v })).toBe(true));
  it("設定檔 false 得 false", () => expect(pairing(lanOn, { lan_pairing: false })).toBe(false));
  it('環境變數 "0" 得 false', () => expect(pairing({ ...lanOn, CONSOLE_LAN_PAIRING: "0" })).toBe(false));
  it("環境變數不能把設定檔的關改回開", () =>
    expect(pairing({ ...lanOn, CONSOLE_LAN_PAIRING: "1" }, { lan_pairing: false })).toBe(false));
  it("lan 關時即使明確關也得 true", () => {
    expect(pairing({}, { lan_pairing: false })).toBe(true);
    expect(pairing({ CONSOLE_LAN_PAIRING: "0" })).toBe(true);
  });
  it("seed 模式即使明確關也得 true", () => {
    expect(pairing({ ...lanOn, CONSOLE_SOURCE: "seed" }, { lan_pairing: false })).toBe(true);
    expect(pairing({ ...lanOn, CONSOLE_SOURCE: "seed", CONSOLE_LAN_PAIRING: "0" })).toBe(true);
  });
});

describe("loadConfig", () => {
  it("沒給 repo 時，從 local_path 的 origin 推出", () => {
    const root = factoryWithOrigin("https://github.com/acme/widget.git");
    const cfg = loadConfig({ root: tmp(), env: {}, raw: { local_path: root } });
    expect(cfg.repo).toBe("acme/widget");
  });

  it("ssh 形式的 origin 也推得出", () => {
    const root = factoryWithOrigin("git@github.com:acme/widget.git");
    const cfg = loadConfig({ root: tmp(), env: {}, raw: { local_path: root } });
    expect(cfg.repo).toBe("acme/widget");
  });

  it("推不出 repo 時啟動失敗", () => {
    const root = factoryWithOrigin(null);
    expect(() => loadConfig({ root: tmp(), env: {}, raw: { local_path: root } })).toThrow(/repo/);
  });

  it("有給 repo 就用它，不去問 git", () => {
    const cfg = loadConfig({ root: tmp(), env: {}, raw: { repo: "a/b", local_path: "/nonexistent" } });
    expect(cfg.repo).toBe("a/b");
  });

  it("預設值：port 4870、source github", () => {
    const cfg = loadConfig({ root: tmp(), env: {}, raw: { repo: "a/b", local_path: "/x" } });
    expect(cfg.port).toBe(4870);
    expect(cfg.source).toBe("github");
  });

  it("CONSOLE_SOURCE=seed 蓋過 source", () => {
    const cfg = loadConfig({ root: tmp(), env: { CONSOLE_SOURCE: "seed" }, raw: { repo: "a/b", local_path: "/x", source: "github" } });
    expect(cfg.source).toBe("seed");
  });

  it("CONSOLE_SOURCE 只認 seed，其他值不蓋過", () => {
    const cfg = loadConfig({ root: tmp(), env: { CONSOLE_SOURCE: "github" }, raw: { repo: "a/b", local_path: "/x", source: "seed" } });
    expect(cfg.source).toBe("seed");
  });

  it("CONSOLE_SEED_DELAY_MS：seed 模式讀它，沒設是 0", () => {
    const raw = { repo: "a/b", local_path: "/x" };
    const on = loadConfig({ root: tmp(), env: { CONSOLE_SOURCE: "seed", CONSOLE_SEED_DELAY_MS: "40" }, raw });
    expect(on.seed_delay_ms).toBe(40);
    expect(loadConfig({ root: tmp(), env: { CONSOLE_SOURCE: "seed" }, raw }).seed_delay_ms).toBe(0);
  });

  it("CONSOLE_SEED_DELAY_MS：github 模式下設了也是 0", () => {
    const raw = { repo: "a/b", local_path: "/x" };
    const cfg = loadConfig({ root: tmp(), env: { CONSOLE_SEED_DELAY_MS: "40" }, raw });
    expect(cfg.source).toBe("github");
    expect(cfg.seed_delay_ms).toBe(0);
  });

  it("CONSOLE_SEED_DELAY_MS：不是非負整數就當沒設", () => {
    const raw = { repo: "a/b", local_path: "/x" };
    for (const v of ["abc", "-5", "1.5", ""]) {
      expect(loadConfig({ root: tmp(), env: { CONSOLE_SOURCE: "seed", CONSOLE_SEED_DELAY_MS: v }, raw }).seed_delay_ms).toBe(0);
    }
  });

  it("local_path 沒給時，從 root 往上找第一個有 .factory/manifest.json 的目錄", () => {
    const factory = factoryWithOrigin("https://github.com/acme/widget.git");
    const root = join(factory, ".factory", "console");
    mkdirSync(root, { recursive: true });
    const cfg = loadConfig({ root, env: {}, raw: {} });
    expect(cfg.local_path).toBe(factory);
    expect(cfg.repo).toBe("acme/widget");
  });

  it("repo 格式不是 owner/name 時失敗", () => {
    expect(() => loadConfig({ root: tmp(), env: {}, raw: { repo: "nope", local_path: "/x" } })).toThrow(/repo/);
  });

  it("source 不是 github 或 seed 時失敗", () => {
    expect(() => loadConfig({ root: tmp(), env: {}, raw: { repo: "a/b", local_path: "/x", source: "x" } })).toThrow(/source/);
  });
});
