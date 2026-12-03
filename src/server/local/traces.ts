// 動作紀錄的位置。第一版對每一筆任務、每一站都回「沒有」。
// #3 定了格式之後只改這一個檔案。
export const NO_TRACE = null;

export function getTrace(_task: number, _station: string): typeof NO_TRACE {
  return NO_TRACE;
}
