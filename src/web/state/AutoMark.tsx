import type { ReactNode } from "react";
import type { Handling } from "../../shared/handling.ts";
import { Icon } from "../icons/Icon.tsx";
import { Refresh } from "../icons/index.ts";

// 代處理的標記：灰色，auto 圖示加文字「代處理」。要介入的什麼都不畫。
// 圖示用 icon-library 現有最接近「A 加循環箭頭」的 Refresh（循環箭頭）。
// 意思靠文字節點，不靠顏色。樣式的 flex-shrink: 0 在 styles.css 的 .auto-mark，標題截斷時標記不被擠掉。
export function AutoMark({ handling }: { handling: Handling }): ReactNode {
  if (handling !== "auto") return null;
  return (
    <span className="auto-mark" data-auto-mark="">
      <Icon of={Refresh} size={14} />
      代處理
    </span>
  );
}
