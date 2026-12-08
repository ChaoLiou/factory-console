import type { Hono } from "hono";
import { matchPulls } from "../line/pull.ts";
import type { CacheControl, ReadSource } from "../source/types.ts";

// 只丟這一筆任務的快取。不送任何 GitHub 事件，不寫檔，一次一筆。
// seed 模式沒有快取（cache 沒給），回 204 什麼都不做。
export function registerRefreshRoutes(
  app: Hono,
  opts: { reader: ReadSource | undefined; cache: CacheControl | undefined },
): void {
  app.post("/api/tasks/:number/refresh", async (c) => {
    if (!/^\d+$/.test(c.req.param("number"))) return c.text("任務編號不合法", 400);
    if (!opts.reader) return c.text("找不到", 404);
    const number = Number(c.req.param("number"));
    try {
      const issues = await opts.reader.listTasks();
      if (!issues.some((i) => i.number === number)) return c.text("找不到", 404);
      if (opts.cache) {
        const pulls = matchPulls(number, await opts.reader.listPulls()).map((p) => p.number);
        opts.cache.refreshTask(number, pulls);
      }
    } catch (e) {
      return c.text(`讀取失敗：${e instanceof Error ? e.message : String(e)}`, 502);
    }
    return c.body(null, 204);
  });
}
