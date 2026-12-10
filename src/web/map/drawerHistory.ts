import type { Box } from "../../shared/model.ts";
import { CELLS } from "./layout.ts";

// 視窗開在哪一站、捲到哪，記在這一筆瀏覽紀錄的 history.state。上一頁回來照著開。
// 不寫 localStorage、不改網址。其他欄位保留。
const KEY = "stationDrawer";

export interface DrawerMemo {
  name: Box;
  scroll: number;
}

export function readDrawer(): DrawerMemo | null {
  if (typeof window === "undefined") return null;
  const s: unknown = window.history.state;
  if (typeof s !== "object" || s === null) return null;
  const v = (s as Record<string, unknown>)[KEY];
  if (typeof v !== "object" || v === null) return null;
  const { name, scroll } = v as { name?: unknown; scroll?: unknown };
  const box = CELLS.find((c) => c.box === name)?.box;
  if (box === undefined) return null;
  return { name: box, scroll: typeof scroll === "number" && Number.isFinite(scroll) && scroll > 0 ? scroll : 0 };
}

export function writeDrawer(memo: DrawerMemo | null): void {
  const s: unknown = window.history.state;
  const rest: Record<string, unknown> = typeof s === "object" && s !== null ? { ...(s as Record<string, unknown>) } : {};
  delete rest[KEY];
  window.history.replaceState(memo === null ? (Object.keys(rest).length === 0 && s === null ? null : rest) : { ...rest, [KEY]: memo }, "");
}
