import type { ReactNode } from "react";

// 名詞定義裡的行內標記：粗體 `**字**` 與程式碼 `` `字` ``。其他一律當一般字。
// 手寫，不用 Markdown 函式庫：只有兩種標記，少一個依賴與它的 HTML 輸出面。
export type Inline =
  | { kind: "text"; text: string }
  | { kind: "bold"; children: Inline[] }
  | { kind: "code"; text: string };

// 由左到右掃一遍。純函式，不丟錯。
// 找不到結尾、或中間沒有字的標記當一般字，掃描從標記後面繼續。
export function parseInline(source: string): Inline[] {
  const out: Inline[] = [];
  let buf = "";
  const flush = (): void => {
    if (buf !== "") out.push({ kind: "text", text: buf });
    buf = "";
  };
  let i = 0;
  while (i < source.length) {
    if (source[i] === "`") {
      const end = source.indexOf("`", i + 1);
      if (end > i + 1) {
        flush();
        out.push({ kind: "code", text: source.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
      buf += "`";
      i += 1;
      continue;
    }
    if (source.startsWith("**", i)) {
      const end = source.indexOf("**", i + 2);
      if (end > i + 2) {
        flush();
        out.push({ kind: "bold", children: parseInline(source.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
      buf += "**";
      i += 2;
      continue;
    }
    buf += source[i];
    i += 1;
  }
  flush();
  return out;
}

function render(parts: Inline[]): ReactNode[] {
  return parts.map((p, n) => {
    if (p.kind === "text") return p.text;
    if (p.kind === "code") return <code key={n}>{p.text}</code>;
    return <strong key={n}>{render(p.children)}</strong>;
  });
}

// 字一律當子節點，由 React 跳脫。不接受 HTML，不帶 style。
export function InlineText({ text }: { text: string }): ReactNode {
  return <>{render(parseInline(text))}</>;
}
