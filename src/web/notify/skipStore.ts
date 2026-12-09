// 唯一碰 localStorage 的「跳過紀錄」檔案。壞了就當空的，寫不進去就吞掉。
import { parseSkipped, type SkippedEntry } from "../../shared/skipped.ts";

export const SKIPPED_KEY = "console-skipped-gates";

export function readSkipped(): SkippedEntry[] {
  try {
    const raw = localStorage.getItem(SKIPPED_KEY);
    if (raw === null) return [];
    return parseSkipped(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function writeSkipped(list: readonly SkippedEntry[]): void {
  try {
    localStorage.setItem(SKIPPED_KEY, JSON.stringify(list));
  } catch {
    // 滿了或被關掉：記憶體裡的紀錄照樣有，只是重載後沒有。
  }
}
