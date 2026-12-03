import { serve } from "@hono/node-server";
import type { AddressInfo } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createApp, type AppOptions } from "./app.ts";
import { loadConfig, readConfigFile } from "./config.ts";
import { hasCredential, initCredential } from "./credential.ts";
import { createGithubSource, createOctokitFromCredential } from "./source/github.ts";
import { createSeedSource } from "./source/seed.ts";

// 寫死。不從設定讀。
export const BIND_HOSTNAME = "127.0.0.1";
export const DEFAULT_PORT = 4870;

export function startServer(
  opts: AppOptions,
): Promise<{ address: AddressInfo; close: () => void }> {
  const app = createApp(opts);
  return new Promise((resolve, reject) => {
    const server = serve({ fetch: app.fetch, hostname: BIND_HOSTNAME, port: opts.port }, (address) => {
      resolve({ address, close: () => server.close() });
    });
    server.once("error", reject);
  });
}

async function main(): Promise<void> {
  // 控制台的根目錄：src/server 或 dist/server 往上兩層。
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const config = loadConfig({ root, env: process.env, raw: readConfigFile(root) });
  initCredential(config.source);

  const [owner, name] = config.repo.split("/") as [string, string];
  const octokit = config.source === "github" ? createOctokitFromCredential() : undefined;
  const reader =
    config.source === "seed"
      ? createSeedSource(join(root, "seed"))
      : octokit
        ? createGithubSource({ octokit, owner, repo: name })
        : undefined;

  const { address } = await startServer({
    ...(reader ? { reader } : {}),
    port: config.port,
    repo: config.repo,
    source: config.source,
    hasCredential,
    webRoot: join(root, "dist", "web"),
  });
  console.log(`控制台在 http://${address.address}:${address.port}，看 ${config.repo}（${config.source}）`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e: unknown) => {
    console.error(`啟動失敗：${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  });
}
