// repo 名的縮寫，最多兩個字。用 Array.from 切，不把一個字（含 emoji）切一半。
// 呼叫端保證不傳空字串；空的與全是分隔符的回空字串。
export function repoInitials(repo: string): string {
  const parts = repo.split(/[-_.\s]+/).filter((p) => p !== "");
  const first = parts[0];
  if (first === undefined) return "";
  const second = parts[1];
  const chars = second !== undefined ? [Array.from(first)[0], Array.from(second)[0]] : Array.from(first).slice(0, 2);
  return chars.join("").toUpperCase();
}
