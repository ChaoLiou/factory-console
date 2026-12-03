import { readFile, stat } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { Hono } from "hono";
import type { Source } from "./config.ts";
import { guard, securityHeaders } from "./guard.ts";

export interface AppOptions {
  port: number;
  repo: string;
  source: Source;
  // 由 main.ts 注入。app 不匯入 credential，拿不到憑證本身。
  hasCredential: () => boolean;
  webRoot: string;
  // 測試用：任何一次要打 GitHub 的動作都會先呼叫它。
  onOctokitCall?: () => void;
}

const NO_CREDENTIAL = "沒有憑證，按鈕不會送出";

// design B1「路由」那張表裡全部的 POST。表外的路徑回 404。
const POST_ROUTES = [
  "/api/tasks",
  "/api/tasks/:number/answer",
  "/api/tasks/:number/status",
  "/api/tasks/:number/kind",
  "/api/tasks/:number/step-back",
  "/api/specs/:feature/files/:file",
  "/api/specs/:feature/approve",
  "/api/specs/:feature/return",
  "/api/pulls/:number/review",
  "/api/pulls/:number/merge",
  "/api/dispatch/run",
];

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webm": "video/webm",
  ".mp4": "video/mp4",
  ".ico": "image/x-icon",
};

// 證據路徑：有 ..、反斜線、空位元組、或解析後跑出基底，一律不合法。
export function isSafeEvidencePath(raw: string): boolean {
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return false;
  }
  if (decoded.includes("\0") || decoded.includes("\\")) return false;
  if (decoded.split("/").some((seg) => seg === "..")) return false;
  const base = resolve("/evidence-base");
  const full = resolve(base, decoded);
  return full === base || full.startsWith(base + sep);
}

export function createApp(opts: AppOptions): Hono {
  const app = new Hono();

  app.use("*", securityHeaders());
  app.use("*", guard(opts.port));

  app.get("/api/health", (c) => c.text("ok"));

  app.get("/api/console", (c) =>
    c.json({ repo: opts.repo, has_credential: opts.hasCredential(), source: opts.source }),
  );

  // 證據：B2 才送檔。B1 只負責擋壞路徑。
  app.get("/api/pulls/:number/evidence/*", (c) => {
    const prefix = `/api/pulls/${c.req.param("number")}/evidence/`;
    const rest = c.req.path.startsWith(prefix) ? c.req.path.slice(prefix.length) : "";
    if (!/^\d+$/.test(c.req.param("number")) || !isSafeEvidencePath(rest)) {
      return c.text("證據路徑不合法", 400);
    }
    return c.text("找不到", 404);
  });

  for (const path of POST_ROUTES) {
    app.post(path, (c) => {
      if (!opts.hasCredential()) {
        return c.json({ ok: false, error: NO_CREDENTIAL });
      }
      // 這一塊只管骨架。真正送事件是 B4 以後。
      return c.json({ ok: false, error: "尚未實作" }, 501);
    });
  }

  // 靜態檔：dist/web。其他一律 404。
  app.get("*", async (c) => {
    if (c.req.path.startsWith("/api/")) return c.text("找不到", 404);
    const rel = c.req.path === "/" ? "index.html" : decodeURIComponentSafe(c.req.path.slice(1));
    if (rel === undefined) return c.text("找不到", 404);
    const root = resolve(opts.webRoot);
    const full = resolve(join(root, rel));
    if (!full.startsWith(root + sep)) return c.text("找不到", 404);
    try {
      if (!(await stat(full)).isFile()) return c.text("找不到", 404);
      const body = await readFile(full);
      return new Response(body, {
        headers: { "Content-Type": MIME[extname(full).toLowerCase()] ?? "application/octet-stream" },
      });
    } catch {
      return c.text("找不到", 404);
    }
  });

  app.notFound((c) => c.text("找不到", 404));
  return app;
}

function decodeURIComponentSafe(s: string): string | undefined {
  try {
    return decodeURIComponent(s);
  } catch {
    return undefined;
  }
}
