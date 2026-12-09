import { afterEach, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig, readConfigFile, resolveLocalPath } from "./config.ts";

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

function writeCfg(dir: string, body: object): string {
  mkdirSync(dir, { recursive: true });
  const p = join(dir, "console.config.json");
  writeFileSync(p, JSON.stringify(body));
  return p;
}

describe("readConfigFile 找法", () => {
  it("CONSOLE_CONFIG 優先於其他位置", () => {
    const base = tmp();
    const root = join(base, "releases", "A");
    writeCfg(root, { port: 1 });
    writeCfg(base, { port: 2 });
    const other = join(tmp(), "x.json");
    writeFileSync(other, JSON.stringify({ port: 3 }));
    expect(readConfigFile(root, { CONSOLE_CONFIG: other }).port).toBe(3);
  });

  it("沒環境變數時四個候選照順序取第一個存在的", () => {
    const base = tmp();
    const root = join(base, "releases", "A");
    mkdirSync(root, { recursive: true });
    writeCfg(base, { port: 4 });
    expect(readConfigFile(root, {}).port).toBe(4);
    writeCfg(join(base, "releases"), { port: 3 });
    expect(readConfigFile(root, {}).port).toBe(3);
    writeCfg(root, { port: 1 });
    expect(readConfigFile(root, {}).port).toBe(1);
  });

  it("上一層不叫 releases 時不看再上一層", () => {
    const base = tmp();
    const root = join(base, "other", "A");
    mkdirSync(root, { recursive: true });
    writeCfg(base, { port: 4 });
    expect(readConfigFile(root, {})).toEqual({});
  });

  it("CONSOLE_CONFIG 指到不存在的檔案，錯誤含路徑，不往下找", () => {
    const root = tmp();
    writeCfg(root, { port: 1 });
    const missing = join(root, "nope.json");
    expect(() => readConfigFile(root, { CONSOLE_CONFIG: missing })).toThrow(missing);
  });

  it("CONSOLE_CONFIG 空字串當沒設", () => {
    const root = tmp();
    writeCfg(root, { port: 1 });
    expect(readConfigFile(root, { CONSOLE_CONFIG: "" }).port).toBe(1);
  });

  it("兩個 release 目錄讀到同一份設定", () => {
    const base = tmp();
    writeCfg(base, { port: 9, repo: "a/b" });
    const a = readConfigFile(join(base, "releases", "A"), {});
    const b = readConfigFile(join(base, "releases", "B"), {});
    expect(a).toEqual(b);
    expect(a.port).toBe(9);
  });

  it("四個候選都沒有時回 {}", () => {
    expect(readConfigFile(tmp(), {})).toEqual({});
  });
});

describe("release 目錄判斷", () => {
  const hint = /local_path.*CONSOLE_CONFIG|CONSOLE_CONFIG.*local_path/;

  function release(): { base: string; rel: string } {
    const base = tmp();
    const rel = join(base, "releases", "abc123");
    mkdirSync(join(rel, ".factory"), { recursive: true });
    writeFileSync(join(rel, ".factory", "manifest.json"), "{}");
    return { base, rel };
  }

  it("沒 local_path、找到的目錄在 releases/ 底下，丟錯且訊息含目錄與提示", () => {
    const { rel } = release();
    const root = join(rel, "dist", "server");
    mkdirSync(root, { recursive: true });
    expect(() => loadConfig({ root, env: {}, raw: { repo: "a/b" } })).toThrow(rel);
    expect(() => loadConfig({ root, env: {}, raw: { repo: "a/b" } })).toThrow(hint);
  });

  it("找不到 manifest 而 root 本身在 releases/ 底下，一樣丟錯", () => {
    const base = tmp();
    const root = join(base, "releases", "abc");
    mkdirSync(root, { recursive: true });
    expect(() => loadConfig({ root, env: {}, raw: { repo: "a/b" } })).toThrow(root);
  });

  it("current 連結的目標一樣丟錯", () => {
    const base = tmp();
    const target = join(base, "versions", "v1");
    mkdirSync(join(target, ".factory"), { recursive: true });
    writeFileSync(join(target, ".factory", "manifest.json"), "{}");
    symlinkSync(target, join(base, "current"));
    expect(() => loadConfig({ root: target, env: {}, raw: { repo: "a/b" } })).toThrow(hint);
  });

  it("有 local_path 指到 release 目錄，照用不丟錯", () => {
    const { rel } = release();
    const cfg = loadConfig({ root: rel, env: {}, raw: { repo: "a/b", local_path: rel } });
    expect(cfg.local_path).toBe(rel);
  });

  it("repo 工作目錄不丟錯，結果是那個 repo 的根目錄", () => {
    const factory = factoryWithOrigin("https://github.com/acme/widget.git");
    const root = join(factory, "dist", "server");
    mkdirSync(root, { recursive: true });
    expect(loadConfig({ root, env: {}, raw: {} }).local_path).toBe(factory);
  });

  it("source 是 seed 時不丟錯", () => {
    const { rel } = release();
    const cfg = loadConfig({ root: rel, env: {}, raw: { repo: "a/b", source: "seed" } });
    expect(cfg.source).toBe("seed");
    expect(loadConfig({ root: rel, env: { CONSOLE_SOURCE: "seed" }, raw: { repo: "a/b" } }).source).toBe("seed");
  });

  it("resolveLocalPath：訊息不含設定檔內容", () => {
    const { rel } = release();
    expect(() => resolveLocalPath({ root: rel, env: {}, raw: { repo: "secret/value" } })).not.toThrow(/secret/);
  });
});
