// 待裁決的來源怎麼寫。字只來自固定的站名與「來源不明」，不引用標題、內文、留言。
export function sourceText(from: string): string {
  return from === "來源不明" ? "來源不明" : `${from}站停下`;
}
