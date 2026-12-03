// Node 版本低於 package.json engines 的最低版本，或跑出版本線，就失敗。
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export function parseMinimum(range) {
  const m = /^>=\s*(\d+)\.(\d+)\.(\d+)/.exec(range.trim());
  if (!m) throw new Error(`看不懂 engines.node：${range}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function parseVersion(v) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(v);
  if (!m) throw new Error(`看不懂版本：${v}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function parseCeiling(range) {
  const m = /<\s*(\d+)(?:\.(\d+)\.(\d+))?/.exec(range);
  return m ? [Number(m[1]), Number(m[2] ?? 0), Number(m[3] ?? 0)] : null;
}

function cmp(a, b) {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

export function checkNode(version, range) {
  const v = parseVersion(version);
  const min = parseMinimum(range);
  const ceil = parseCeiling(range);
  if (cmp(v, min) < 0) {
    return { ok: false, reason: `Node ${version} 低於最低修補版本 ${min.join(".")}` };
  }
  if (ceil && cmp(v, ceil) >= 0) {
    return { ok: false, reason: `Node ${version} 跑出版本線（${range}）` };
  }
  return { ok: true };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const version = process.argv[2] ?? process.version;
  const result = checkNode(version, pkg.engines.node);
  if (!result.ok) {
    console.error(result.reason);
    process.exit(1);
  }
  console.log(`Node ${version} 符合 ${pkg.engines.node}`);
}
