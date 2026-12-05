import type { Hono } from "hono";
import type { Source } from "../config.ts";
import { defaultDockerRun, listTaskContainers, type DockerRun } from "../docker/docker.ts";
import { readSeedContainers } from "../docker/seed.ts";

export interface ContainerRouteOptions {
  source: Source;
  seedDir?: string;
  // 注入的 docker。沒給就用 execFile 的預設。
  docker?: DockerRun;
  now?: () => string;
}

// 只有 GET。不依賴 reader，沒有 GitHub 憑證也註冊。沒有 events：這條路由不送任何 GitHub 事件。
// query 字串一律忽略；瀏覽器只給任務編號，容器由 server 自己找。
export function registerContainerRoutes(app: Hono, opts: ContainerRouteOptions): void {
  app.get("/api/tasks/:number/containers", async (c) => {
    const raw = c.req.param("number");
    if (!/^\d+$/.test(raw)) return c.text("任務編號不合法", 400);
    const task = Number(raw);
    const now = () => (opts.now ? new Date(opts.now()) : new Date());
    const result =
      opts.source === "seed"
        ? readSeedContainers(opts.seedDir ?? "", task, now)
        : await listTaskContainers(task, opts.docker ?? defaultDockerRun, now);
    c.header("Cache-Control", "no-store");
    return c.json(result);
  });
}
