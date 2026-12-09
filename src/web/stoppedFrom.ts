import type { Place } from "../shared/model.ts";

// 待裁決卡片的來源那一行。字只來自固定的站名與「來源不明」，不引用標題、內文、留言。
// 電腦版與手機首頁用同一份對照。
export function stoppedFromText(from: Place["stopped_from"] | undefined): string {
  if (from === null || from === undefined || from === "來源不明") return "來源不明";
  return `來源：${from}站`;
}
