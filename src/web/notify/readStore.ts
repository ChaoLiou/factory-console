// 鈴鐺已讀的儲存。唯一碰 localStorage 的檔案。壞了就當第一次，寫不進去就吞掉。
// 設計見 specs/bell-notifications/design.md 6.3。不讀瀏覽器時鐘：時間都由呼叫端傳進來。
import { idPattern, NOTIFY_WINDOW_DAYS, READ_IDS_MAX, type ReadState } from "../../shared/notify.ts";

export const READ_KEY = "console-bell-read-v2";

const OLD_KEYS = ["console-skipped-gates", "console-bell-seen"] as const;

function valid(v: unknown): v is ReadState {
  if (typeof v !== "object" || v === null) return false;
  const o = v as { base?: unknown; ids?: unknown };
  if (typeof o.base !== "string" || Number.isNaN(Date.parse(o.base))) return false;
  if (!Array.isArray(o.ids)) return false;
  return o.ids.every((x) => typeof x === "string" && idPattern.test(x));
}

// 舊 key 只移除，不讀值。
export function dropOldKeys(): void {
  for (const k of OLD_KEYS) {
    try {
      localStorage.removeItem(k);
    } catch {
      // 被關掉：舊值留著沒有害處。
    }
  }
}

export function writeState(s: ReadState): void {
  try {
    localStorage.setItem(READ_KEY, JSON.stringify({ base: s.base, ids: [...s.ids] }));
  } catch {
    // 滿了或被關掉：記憶體裡的照樣有，只是重載後沒有。
  }
}

// 沒有、壞了、形狀不對、讀不到：當第一次。base 是 now（Console.now），此刻以前的通知都算已讀。
export function readState(now: string): ReadState {
  try {
    const raw = localStorage.getItem(READ_KEY);
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw);
      if (valid(parsed)) return { base: parsed.base, ids: [...parsed.ids] };
    }
  } catch {
    // 落到下面當第一次。
  }
  const first: ReadState = { base: now, ids: [] };
  writeState(first);
  dropOldKeys();
  return first;
}

// 編號最後一段是秒數。比 now 往前 30 天早的丟掉。
function recent(id: string, now: string): boolean {
  const sec = Number(id.slice(id.lastIndexOf(".") + 1));
  return sec * 1000 >= Date.parse(now) - NOTIFY_WINDOW_DAYS * 86_400_000;
}

export function markRead(s: ReadState, id: string, now: string): ReadState {
  const kept = s.ids.filter((x) => x !== id && recent(x, now));
  kept.push(id);
  return { base: s.base, ids: kept.slice(-READ_IDS_MAX) };
}

// base 用 server 回的 now，不用瀏覽器時鐘，也不用清單裡最新那一筆。
export function markAllRead(_s: ReadState, serverNow: string): ReadState {
  return { base: serverNow, ids: [] };
}
