import { join } from "node:path";
import { readTextCached } from "./fs-cache.ts";

// ISO 8601：日期加時間加時區。只有日期或其他寫法不算。
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

// seed 模式的「現在」。讀不到或不是 ISO 8601 就丟錯，讓啟動失敗，訊息寫出檔名。
export function readSeedNow(seedDir: string): string {
  const file = join(seedDir, "now.txt");
  let text: string;
  try {
    text = readTextCached(file);
  } catch (e) {
    throw new Error(`讀不到 ${file}：${e instanceof Error ? e.message : String(e)}`);
  }
  const line = text.trim();
  if (!ISO_RE.test(line) || Number.isNaN(Date.parse(line))) {
    throw new Error(`${file} 不是 ISO 8601 時間：${JSON.stringify(line)}`);
  }
  return line;
}
