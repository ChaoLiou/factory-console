// 分頁標題。三種筆數都寫，各自帶名稱，順序同待決定卡；筆數是整數十進位，不縮寫。三種都是 0 就沒有數字。
export function pageTitle(count: { owner: number; parked: number; auto: number }): string {
  return count.owner + count.parked + count.auto > 0
    ? `(要你介入 ${count.owner}・待開工 ${count.parked}・代處理 ${count.auto}) Fac Console`
    : "Fac Console";
}
