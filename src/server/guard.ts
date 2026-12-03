import type { MiddlewareHandler } from "hono";

export const CSP =
  "default-src 'self'; img-src 'self'; media-src 'self'; connect-src 'self'; frame-ancestors 'none'";

// 最外層：每一個回應都帶，包括 403、404。不回任何 Access-Control-Allow-*。
export function securityHeaders(): MiddlewareHandler {
  return async (c, next) => {
    await next();
    c.res.headers.set("Content-Security-Policy", CSP);
    c.res.headers.set("X-Content-Type-Options", "nosniff");
    c.res.headers.set("Referrer-Policy", "no-referrer");
  };
}

// Host 必須是 127.0.0.1:<埠> 或 localhost:<埠>。擋 DNS rebinding。
// Origin 必須是同一組，沒有也拒絕，只套在 POST。擋跨站請求。
// Content-Type 必須是 application/json，只套在 POST。逼瀏覽器先送 preflight，而 server 不回 CORS，preflight 一定失敗。
export function guard(port: number): MiddlewareHandler {
  const hosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
  const origins = new Set([`http://127.0.0.1:${port}`, `http://localhost:${port}`]);
  return async (c, next) => {
    const host = c.req.header("Host");
    if (!host || !hosts.has(host)) return c.text("Host 不對", 403);

    if (c.req.method === "POST") {
      const origin = c.req.header("Origin");
      if (!origin || !origins.has(origin)) return c.text("Origin 不對", 403);
      const type = (c.req.header("Content-Type") ?? "").split(";")[0]!.trim().toLowerCase();
      if (type !== "application/json") return c.text("內容型別必須是 application/json", 415);
    }
    await next();
  };
}
