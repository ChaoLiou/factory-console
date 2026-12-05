import type { Box } from "../../shared/model.ts";

// 產線圖的版面。每一框的位置、大小、筆數上限都寫死，不隨任務數量變。
// 數字照 specs/console-pipeline/ui/pipeline.dc.html。

export type Row = "top" | "mid" | "bottom";

export interface Cell {
  box: Exclude<Box, "異常">;
  row: Row;
  x: number;
  y: number;
  w: number;
  h: number;
  // 框裡最多放幾筆。0 表示框裡不放任務，只放數量，點框名才列出來。
  cap: number;
  // 這一框是廠主手上的（關卡、停下來），不是工人在做的。
  owner: boolean;
  // 框下方的一行說明。
  note?: string;
}

export const MAP_WIDTH = 1400;
export const MAP_HEIGHT = 970;

export const CELLS: readonly Cell[] = [
  { box: "畫面分支", row: "top", x: 20, y: 170, w: 224, h: 130, cap: 2, owner: true },
  { box: "規格關卡", row: "top", x: 268, y: 50, w: 220, h: 250, cap: 5, owner: true },
  { box: "審查關卡", row: "top", x: 776, y: 130, w: 170, h: 170, cap: 3, owner: true, note: "↩ 可退回實作" },
  { box: "驗證關卡", row: "top", x: 970, y: 170, w: 170, h: 130, cap: 2, owner: true, note: "↩ 可退回實作" },
  { box: "入口", row: "mid", x: 20, y: 366, w: 90, h: 110, cap: 1, owner: false },
  { box: "分辨", row: "mid", x: 134, y: 366, w: 110, h: 120, cap: 2, owner: false },
  { box: "規格", row: "mid", x: 268, y: 366, w: 220, h: 120, cap: 2, owner: false },
  { box: "實作", row: "mid", x: 512, y: 366, w: 240, h: 300, cap: 6, owner: false },
  { box: "審查", row: "mid", x: 776, y: 366, w: 170, h: 120, cap: 2, owner: false },
  { box: "驗證", row: "mid", x: 970, y: 366, w: 170, h: 120, cap: 2, owner: false },
  { box: "上線", row: "mid", x: 1164, y: 366, w: 100, h: 110, cap: 1, owner: false },
  { box: "監控", row: "mid", x: 1288, y: 366, w: 90, h: 110, cap: 1, owner: false, note: "↩ 開新任務" },
  { box: "補資訊", row: "bottom", x: 20, y: 726, w: 224, h: 130, cap: 2, owner: true },
  { box: "待決定", row: "bottom", x: 268, y: 726, w: 484, h: 226, cap: 5, owner: true },
  { box: "不做", row: "bottom", x: 776, y: 726, w: 170, h: 70, cap: 0, owner: false, note: "任務留著" },
];

// 三排的底色帶。y 與 h 照定版畫面。
export const BANDS: readonly { row: Row; y: number; h: number; name: string; sub: string }[] = [
  { row: "top", y: 0, h: 312, name: "等你決定", sub: "關卡" },
  { row: "mid", y: 312, h: 372, name: "產線", sub: "工人在做" },
  { row: "bottom", y: 684, h: 286, name: "停下來", sub: "等你補話或決定" },
];

// 框與框之間的線。只是裝飾。
// 前七條是主線，其後依序是：關卡與它的站之間、跳過規格、回頭、停靠。
export const LINES: readonly string[] = [
  "M110 400H132",
  "M244 400H266",
  "M488 400H510",
  "M752 400H774",
  "M946 400H968",
  "M1140 400H1162",
  "M1264 400H1286",
  "M360 366V304",
  "M396 304V364",
  "M843 366V304",
  "M879 304V364",
  "M1037 366V304",
  "M1073 304V364",
  "M189 366V304",
  "M244 250C290 260 300 320 300 364",
  "M170 486V724",
  "M224 486C224 640 330 640 330 724",
  "M234 366C300 322 600 322 632 364",
];

export const cellOf = (box: Cell["box"]): Cell => {
  const c = CELLS.find((x) => x.box === box);
  if (c === undefined) throw new Error(`版面沒有這一框：${box}`);
  return c;
};
