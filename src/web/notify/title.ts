// 分頁標題。筆數是整數十進位，不縮寫。
export function pageTitle(pendingCount: number): string {
  return pendingCount > 0 ? `(${pendingCount}) 控制台` : "控制台";
}
