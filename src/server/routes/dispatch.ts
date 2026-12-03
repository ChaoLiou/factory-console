import type { Hono } from "hono";
import type { DispatchRunner } from "../dispatch/run.ts";

// 立刻回「開始跑了」。一輪派工可能跑幾十分鐘，一個請求撐不了那麼久。
// 沒有憑證的檢查由 app.ts 在這之前做。
export function registerDispatchRoutes(app: Hono, runner: DispatchRunner): void {
  app.get("/api/dispatch", (c) => c.json(runner.state()));
  app.post("/api/dispatch/run", (c) => {
    const res = runner.start();
    return res.ok ? c.json({ ok: true }) : c.json(res);
  });
}
