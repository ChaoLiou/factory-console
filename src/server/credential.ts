import { execFileSync } from "node:child_process";
import type { Source } from "./config.ts";

// 憑證只活在這個變數裡。不寫檔、不寫日誌、不放進 process.env。
let credential: string | undefined;

type RunGh = (args: string[]) => string;

const runGh: RunGh = (args) => execFileSync("gh", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });

export function initCredential(source: Source, run: RunGh = runGh): void {
  credential = undefined;
  if (source === "seed") return;
  try {
    const token = run(["auth", "token"]).trim();
    if (token) credential = token;
  } catch {
    // 拿不到就是沒有憑證。畫面照樣畫，按鈕不會送出。
  }
}

export function hasCredential(): boolean {
  return credential !== undefined;
}

// 只有 source/github.ts 與 events/writer.ts 可以呼叫。
export function getCredential(): string | undefined {
  return credential;
}
