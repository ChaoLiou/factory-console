// 分頁標題。兩種筆數都寫，各自帶名稱；筆數是整數十進位，不縮寫。兩種都是 0 就沒有數字。
export function pageTitle(count: { owner: number; auto: number }): string {
  return count.owner + count.auto > 0 ? `(要介入 ${count.owner}・代處理 ${count.auto}) Fac Console` : "Fac Console";
}
