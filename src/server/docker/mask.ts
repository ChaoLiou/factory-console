// 遮憑證。純函式。第二道防線：只認已知樣式，遮不到的寧可多遮。
// 長度不洩漏：一律換成固定的 [已遮]。

const MASK = "[已遮]";
const MIN_BODY = 20;

// 前綴加本體。本體可以被換行切開（\r?\n 夾在中間）。
// 前綴後面不到 20 個英數字元就不是憑證，原樣留著。
const GITHUB_RE = /(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]*(?:\r?\n[A-Za-z0-9_]+)*/g;
const CLAUDE_RE = /sk-ant-[A-Za-z0-9_-]*(?:\r?\n[A-Za-z0-9_-]+)*/g;

// 變數名留著，值到空白為止。
const ENV_RE = /\b((?:GH_TOKEN|GITHUB_TOKEN|CLAUDE_CODE_OAUTH_TOKEN)=)\S+/g;

// Authorization 標頭：前綴留著，後面那一段換掉。
const AUTH_RE = /(Authorization:[ \t]*(?:(?:Bearer|token|Basic)[ \t]+)?)\S+/gi;
// 沒有標頭名、單獨出現的 Bearer，值要夠長才算。
const BEARER_RE = /\b(Bearer[ \t]+)[A-Za-z0-9._~+/=-]{20,}/g;

function maskIfLong(prefixLen: number): (m: string) => string {
  return (m) => (m.slice(prefixLen).replace(/[^A-Za-z0-9]/g, "").length >= MIN_BODY ? MASK : m);
}

export function maskSecrets(text: string): string {
  return text
    .replace(ENV_RE, `$1${MASK}`)
    .replace(AUTH_RE, `$1${MASK}`)
    .replace(GITHUB_RE, (m) => maskIfLong(m.startsWith("github_pat_") ? 11 : 4)(m))
    .replace(CLAUDE_RE, maskIfLong(7))
    .replace(BEARER_RE, `$1${MASK}`);
}
