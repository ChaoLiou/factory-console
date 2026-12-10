// 唯一碰 localStorage 的「跳過紀錄」檔案。壞了就當空的，寫不進去就吞掉。
import { parseSkipped, type SkippedEntry } from "../../shared/skipped.ts";

export const SKIPPED_KEY = "console-skipped-gates";

export const SEEN_KEY = "console-bell-seen";

// 上一次打開鈴鐺時看到的最新 at。沒有、壞了、讀不到都回 null。
export function readSeen(): string | null {
  try {
    return localStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
}

export function writeSeen(at: string): void {
  try {
    localStorage.setItem(SEEN_KEY, at);
  } catch {
    // 寫不進去：只是重載後紅點會再亮。
  }
}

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
