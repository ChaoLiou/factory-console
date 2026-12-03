// 掃建置輸出有沒有像 GitHub 憑證的字串。用法：node scripts/check-secrets.mjs dist
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const PATTERN = /(?:ghp_|gho_|ghu_|ghs_|ghr_|github_pat_)[A-Za-z0-9_]+/g;

export function scanDir(dir) {
  const hits = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      hits.push(...scanDir(path));
    } else if (entry.isFile()) {
      const text = readFileSync(path, "latin1");
      for (const m of text.matchAll(PATTERN)) {
        // 只回報前綴，不把整段憑證印進日誌。
        hits.push({ file: path, prefix: m[0].slice(0, 4) });
      }
    }
  }
  return hits;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2];
  if (!dir) {
    console.error("用法：node scripts/check-secrets.mjs <目錄>");
    process.exit(2);
  }
  let ok = false;
  try {
    ok = statSync(dir).isDirectory();
  } catch {
    // 落到下面
  }
  if (!ok) {
    console.error(`${dir} 不存在。先 build，再掃。`);
    process.exit(2);
  }
  const hits = scanDir(dir);
  if (hits.length > 0) {
    for (const h of hits) console.error(`${h.file}：像憑證的字串（${h.prefix}…）`);
    process.exit(1);
  }
  console.log(`${dir} 裡沒有像憑證的字串`);
}
