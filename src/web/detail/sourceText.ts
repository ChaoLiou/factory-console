import type { Task } from "../../shared/model.ts";
import { sourceWord } from "../../shared/waiting-on.ts";

// 待裁決的來源怎麼寫。字只來自固定的站名、「來源不明」與「待開工」，不引用標題、內文、留言。
// 沒有來源回 null。
export function sourceText(task: Task): string | null {
  const word = sourceWord(task);
  if (word === null) return null;
  return word === "待開工" || word === "來源不明" ? word : `${word}站停下`;
}
