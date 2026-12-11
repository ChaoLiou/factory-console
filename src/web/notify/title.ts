import { HANDLING_NAME } from "../state/AutoMark.tsx";

// 分頁標題。三種筆數都寫，各自帶名稱，順序同待決定卡；筆數是整數十進位，不縮寫。三種都是 0 就沒有數字。
export function pageTitle(count: { owner: number; parked: number; auto: number }): string {
  const n = HANDLING_NAME;
  return count.owner + count.parked + count.auto > 0
    ? `(${n.owner} ${count.owner}・${n.parked} ${count.parked}・${n.auto} ${count.auto}) Fac Console`
    : "Fac Console";
}
