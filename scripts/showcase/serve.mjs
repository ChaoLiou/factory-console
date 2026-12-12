// 展示版的靜態伺服器。只供應 dist/showcase，只綁 127.0.0.1，只回 GET、HEAD。
import { existsSync, statSync } from "node:fs";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";

const ROOT = "dist/showcase";
const HOST = "127.0.0.1";
const MAIN_PORT = 4870;

function fail(reason) {
  process.stderr.write(`展示版伺服器：${reason}\n`);
  process.exit(1);
}

const port = Number(process.env.SHOWCASE_PORT ?? 4871);
if (!Number.isInteger(port) || port < 1 || port > 65535) fail(`埠不合法：${process.env.SHOWCASE_PORT}`);
if (port === MAIN_PORT) fail(`不可以用 ${MAIN_PORT}，那是一般預覽`);
if (!existsSync(ROOT) || !statSync(ROOT).isDirectory()) fail(`${ROOT} 不存在`);

const app = new Hono();
app.use("*", async (c, next) => {
  if (c.req.method !== "GET" && c.req.method !== "HEAD") {
    return c.text("Method Not Allowed", 405, { Allow: "GET, HEAD" });
  }
  await next();
});
app.use("*", serveStatic({ root: ROOT }));
app.notFound((c) => c.text("Not Found", 404));

const server = serve({ fetch: app.fetch, port, hostname: HOST });
server.on("error", (err) => fail(`起不來：${err.message}`));
