import type { ReactNode } from "react";

// 把標題裡命中的字包進 <mark>。一律以文字輸出，不插 HTML。
// query 空的、或標題裡沒有，原樣回傳。
export function Mark({ text, query }: { text: string; query: string }): ReactNode {
  const q = query.trim().toLowerCase();
  const lower = text.toLowerCase();
  // 轉小寫會改變長度的字（例如帶點的大寫 İ）位置對不上，不標。
  if (q === "" || lower.length !== text.length) return text;
  const parts: ReactNode[] = [];
  let from = 0;
  for (let at = lower.indexOf(q, from); at !== -1; at = lower.indexOf(q, from)) {
    if (at > from) parts.push(text.slice(from, at));
    parts.push(<mark key={at}>{text.slice(at, at + q.length)}</mark>);
    from = at + q.length;
  }
  if (parts.length === 0) return text;
  if (from < text.length) parts.push(text.slice(from));
  return <>{parts}</>;
}
