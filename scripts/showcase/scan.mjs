// 整份掃描。對輸出目錄呼叫 check-secrets.mjs 的 scanDir（不改該檔）。
import { relative } from "node:path";
import { scanDir } from "../check-secrets.mjs";

export function scanSnapshot(dir) {
  const hits = scanDir(dir);
  return { ok: hits.length === 0, hits };
}

// 日誌只寫前綴（前 4 字）與檔，不寫命中的內容（Req 3.3）。
export function describeHits(hits, dir) {
  return hits.map((h) => `機密掃描命中，前綴 ${h.prefix}，檔 ${relative(dir, h.file)}`);
}
