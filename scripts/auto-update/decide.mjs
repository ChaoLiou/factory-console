// 更新判斷：純函式。不碰檔案系統、git、時鐘。
// 規則見 specs/auto-update/design.md 6.1。

const DOC_PREFIXES = ["specs/", "docs/"];

function isDocPath(path) {
  return DOC_PREFIXES.some((prefix) => path.startsWith(prefix));
}

export function decide({ main, running, lastSeen, lastFailed, changed }) {
  if (main === running) {
    return { action: "skip", installDeps: false, reason: "up-to-date" };
  }
  if (lastFailed && main === lastFailed) {
    return { action: "skip", installDeps: false, reason: "already-failed" };
  }
  if (lastSeen && main === lastSeen) {
    return { action: "skip", installDeps: false, reason: "already-seen" };
  }
  if (changed.every(isDocPath)) {
    return { action: "record", installDeps: false, reason: "docs-only" };
  }
  return {
    action: "update",
    installDeps: changed.includes("package-lock.json"),
    reason: "code-changed",
  };
}
