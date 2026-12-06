import { serve } from "@hono/node-server";
import type { AddressInfo } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveAccount } from "./account.ts";
import { createApp, type AppOptions } from "./app.ts";
import { loadConfig, readConfigFile } from "./config.ts";
import { hasCredential, initCredential } from "./credential.ts";
import { createDispatchRunner } from "./dispatch/run.ts";
import { createEventContext } from "./events/context.ts";
import { dispatchOutcomePath, readDispatchOutcome } from "./local/dispatch-outcome.ts";
import { dispatchStatePath, readDispatchState } from "./local/dispatch-state.ts";
import { readSeedNow } from "./local/now.ts";
import { loadDispatchTable } from "./line/table.ts";
import { readTraceIndex } from "./local/traces.ts";
import type { LineContext } from "./routes/read.ts";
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

// 派工表啟動時讀一次，讀不到就丟錯，讓啟動失敗。派工紀錄每一次請求重讀。
export function createLineContext(
  config: { source: "github" | "seed"; local_path: string; account?: string },
  root: string,
  account: string | null = resolveAccount(config),
): LineContext {
  const table = loadDispatchTable(config.local_path);
  const statePath = dispatchStatePath({
    source: config.source,
    local_path: config.local_path,
    seedDir: join(root, "seed"),
  });
  // github 模式讀工廠的動作紀錄；seed 模式只讀 seed/traces，不碰前者。
  const traceDir =
    config.source === "seed" ? join(root, "seed", "traces") : join(config.local_path, ".factory", "traces");
  return {
    table,
    account,
    dispatchRecords: () => readDispatchState(statePath),
    dispatchOutcomes: () =>
      readDispatchOutcome(
        dispatchOutcomePath({ source: config.source, local_path: config.local_path, seedDir: join(root, "seed") }),
      ),
    traces: () => readTraceIndex(traceDir),
  };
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
      ? createSeedSource(join(root, "seed"), { delayMs: config.seed_delay_ms })
      : octokit
        ? createGithubSource({ octokit, owner, repo: name })
        : undefined;

  // seed 模式的 now 啟動時讀一次，讀不到或不是 ISO 8601 就啟動失敗。
  const seedNow = config.source === "seed" ? readSeedNow(join(root, "seed")) : undefined;
  const line = createLineContext(config, root);
  // 送 GitHub 事件的環境。只有讀得到又有憑證時才有。repo 在這裡綁死。
  const events =
    octokit && reader ? createEventContext({ octokit, owner, repo: name, reader, account: line.account }) : undefined;

  const { address } = await startServer({
    ...(reader ? { reader } : {}),
    ...(events ? { events } : {}),
    line,
    seedDir: join(root, "seed"),
    // github 讀 local_path，seed 讀控制台自己的 repo 根目錄。
    glossaryDir: config.source === "seed" ? root : config.local_path,
    ...(seedNow ? { now: () => seedNow } : {}),
    dispatch: createDispatchRunner({ source: config.source, localPath: config.local_path }),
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
