import { execFileSync } from "node:child_process";
import type { Source } from "./config.ts";

type RunGh = (args: string[]) => string;

const runGh: RunGh = (args) => execFileSync("gh", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });

// seed 資料裡工廠的帳號。
export const SEED_ACCOUNT = "seed-owner";

// 只有這個帳號寫的證據與風險說明算數。工廠的工人都用這個帳號留言。
// 設定檔明寫就用它；沒寫就問 gh（跟 gh auth token 同一個帳號）；問不到就是 null，不猜。
export function resolveAccount(config: { source: Source; account?: string }, run: RunGh = runGh): string | null {
  if (config.account) return config.account;
  if (config.source === "seed") return SEED_ACCOUNT;
  try {
    const login = run(["api", "user", "--jq", ".login"]).trim();
    return login === "" ? null : login;
  } catch {
    return null;
  }
}
