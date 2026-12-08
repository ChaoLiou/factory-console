import type { Box } from "../../shared/model.ts";

// 產線圖的版面。三條帶，每條八欄，欄等寬（CSS 的 repeat(8, minmax(0, 1fr))）。
// 有任務的格子跨幾欄照 docs/design/ui-remap/design/Main.dc.html。格子的寬度不隨任務數量或標題長短變。

export type Row = "top" | "mid" | "bottom";

export const COLUMNS = 8;

export interface Cell {
  box: Box;
  row: Row;
  // 從第幾欄開始（1 起算）、跨幾欄。
  col: number;
  span: number;
  // 框裡最多放幾筆。0 表示框裡不放任務，只放數量，點框名才列出來。
  cap: number;
  // 這一框是廠主手上的（關卡、停下來），不是工人在做的。
  owner: boolean;
  // 框下方的一行說明。
  note?: string;
}

export const CELLS: readonly Cell[] = [
  { box: "畫面分支", row: "top", col: 1, span: 2, cap: 2, owner: true },
  { box: "規格關卡", row: "top", col: 3, span: 1, cap: 5, owner: true },
  { box: "審查關卡", row: "top", col: 5, span: 1, cap: 3, owner: true, note: "↩ 可退回實作" },
  { box: "驗證關卡", row: "top", col: 6, span: 1, cap: 2, owner: true, note: "↩ 可退回實作" },
  { box: "入口", row: "mid", col: 1, span: 1, cap: 1, owner: false },
  { box: "分辨", row: "mid", col: 2, span: 1, cap: 2, owner: false },
  { box: "規格", row: "mid", col: 3, span: 1, cap: 2, owner: false },
  { box: "實作", row: "mid", col: 4, span: 1, cap: 6, owner: false },
  { box: "審查", row: "mid", col: 5, span: 1, cap: 2, owner: false },
  { box: "驗證", row: "mid", col: 6, span: 1, cap: 2, owner: false },
  { box: "上線", row: "mid", col: 7, span: 1, cap: 1, owner: false },
  { box: "監控", row: "mid", col: 8, span: 1, cap: 1, owner: false, note: "↩ 開新任務" },
  { box: "補資訊", row: "bottom", col: 1, span: 2, cap: 2, owner: true },
  { box: "待決定", row: "bottom", col: 3, span: 2, cap: 5, owner: true },
  { box: "不做", row: "bottom", col: 5, span: 1, cap: 0, owner: false, note: "任務留著" },
  { box: "異常", row: "bottom", col: 6, span: 2, cap: 4, owner: false },
];

export const BANDS: readonly { row: Row; name: string; sub: string }[] = [
  { row: "top", name: "等你決定", sub: "關卡：工人做完，停下來等你" },
  { row: "mid", name: "產線", sub: "工人在做" },
  { row: "bottom", name: "停下來", sub: "等你補話或決定" },
];

export const cellOf = (box: Cell["box"]): Cell => {
  const c = CELLS.find((x) => x.box === box);
  if (c === undefined) throw new Error(`版面沒有這一框：${box}`);
  return c;
};
