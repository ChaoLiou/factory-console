import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readConfigFile, resolveLocalPath } from "../config.ts";
import { monitorLogPath } from "./record.ts";
import { errorsReport, summarize, trafficReport } from "./summarize.ts";

const DAY_MS = 86_400_000;
const ISO_8601 = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

export interface CliResult {
  out: string;
  code: number;
}

function usage(): CliResult {
  return { out: JSON.stringify({ error: "用法：errors 或 traffic，選填 --since <ISO 8601>，不能晚於現在" }), code: 2 };
}

// 純函式：標準輸出的內容與退出碼。不印、不退出，測試直接呼叫。
export function runCli(argv: string[], o: { file: string; now: () => number }): CliResult {
  const [cmd, ...rest] = argv;
  if (cmd !== "errors" && cmd !== "traffic") return usage();

  const until = o.now();
  let since = until - DAY_MS;
  if (rest.length > 0) {
    const [flag, value, ...extra] = rest;
    if (flag !== "--since" || value === undefined || extra.length > 0 || !ISO_8601.test(value)) return usage();
    since = Date.parse(value);
    if (Number.isNaN(since) || since > until) return usage();
  }

  const w = { since, until };
  try {
    const s = summarize(o.file, w);
    const report = cmd === "errors" ? errorsReport(s, w) : trafficReport(s, w);
    return { out: JSON.stringify(report), code: 0 };
  } catch {
    return { out: JSON.stringify({ source: cmd, error: "讀不到日誌" }), code: 1 };
  }
}

function main(): void {
  // 控制台的根目錄：src/server/monitor-log 或 dist/server/monitor-log 往上三層。不靠 cwd。
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
  let localPath: string;
  try {
    localPath = resolveLocalPath({ root, env: process.env, raw: readConfigFile(root, process.env) });
  } catch {
    process.stdout.write(`${JSON.stringify({ error: "讀不到設定" })}\n`);
    process.exitCode = 1;
    return;
  }
  const r = runCli(process.argv.slice(2), { file: monitorLogPath(localPath), now: () => Date.now() });
  process.stdout.write(`${r.out}\n`);
  process.exitCode = r.code;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
