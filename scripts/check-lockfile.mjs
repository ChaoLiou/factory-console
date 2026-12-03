// package-lock.json 變了而 package.json 沒變，就失敗。
// 比對基準：第一個參數，或環境變數 LOCKFILE_BASE，預設 origin/main。
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export function lockfileViolation(changedFiles) {
  return changedFiles.includes("package-lock.json") && !changedFiles.includes("package.json");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const base = process.argv[2] ?? process.env.LOCKFILE_BASE ?? "origin/main";
  let out;
  try {
    out = execFileSync("git", ["diff", "--name-only", base], { encoding: "utf8" });
  } catch (e) {
    console.error(`讀不到比對基準 ${base}：${e.message}`);
    process.exit(1);
  }
  const changed = out.split("\n").filter(Boolean);
  if (lockfileViolation(changed)) {
    console.error("package-lock.json 變了，但 package.json 沒變。依賴被偷偷換了？");
    process.exit(1);
  }
  console.log("lockfile 沒有單獨變動");
}
