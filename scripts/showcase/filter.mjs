// 改寫與欄位移除。design 第 6.1 節的欄位表。
import { hasSecret } from "./allowlist.mjs";

export const REMOVED = Object.freeze({ removed: "展示版不提供" });

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ctx：{ home, user, factory }。路徑與帳號改成固定代稱。
export function rewriteString(text, ctx) {
  let s = text;
  if (ctx.factory) {
    s = s.replace(new RegExp(`${esc(ctx.factory)}/\\.worktrees/[^/\\s"'\\\\]+`, "g"), "<worktree>");
    s = s.replaceAll(ctx.factory, "<factory>");
  }
  if (ctx.home) s = s.replaceAll(ctx.home, "<home>");
  // 別人的家目錄也不帶名字出去。
  s = s.replace(/\/home\/[^/\s"'\\]+/g, "<home>");
  if (ctx.user && ctx.user.length >= 3) {
    s = s.replace(new RegExp(`(?<![A-Za-z0-9_])${esc(ctx.user)}(?![A-Za-z0-9_])`, "g"), "<user>");
  }
  // 本機位址：127.0.0.1、localhost，可帶埠。
  s = s.replace(/https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?/g, "<local>");
  s = s.replace(/(?:127\.0\.0\.1|localhost)(?::\d+)?/g, "<local>");
  return s;
}

// 走過整個值。字串先掃機密：命中就把整個欄位換成 REMOVED 並記路徑；沒命中才改寫。
export function filterValue(value, apiPath, ctx) {
  const removed = [];
  const walk = (v, where) => {
    if (typeof v === "string") {
      if (hasSecret(v)) {
        removed.push(`${apiPath}#${where}`);
        return { ...REMOVED };
      }
      return rewriteString(v, ctx);
    }
    if (Array.isArray(v)) return v.map((x, i) => walk(x, `${where}[${i}]`));
    if (v !== null && typeof v === "object") {
      const out = {};
      for (const [k, x] of Object.entries(v)) {
        out[rewriteString(k, ctx)] = walk(x, where === "" ? k : `${where}.${k}`);
      }
      return out;
    }
    return v;
  };
  return { value: walk(value, ""), removed };
}
