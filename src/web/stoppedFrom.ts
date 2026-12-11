import type { Task } from "../shared/model.ts";
import { sourceWord } from "../shared/waiting-on.ts";

// 待裁決卡片的來源那一行。字只來自固定的站名、「來源不明」與「待開工」，不引用標題、內文、留言。
// 電腦版與手機首頁用同一份對照。
export function stoppedFromText(task: Task): string {
  const word = sourceWord(task);
  if (word === "待開工") return word;
  if (word === null || word === "來源不明") return "來源不明";
  return `來源：${word}站`;
}
