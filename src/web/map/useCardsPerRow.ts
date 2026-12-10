import { type RefObject, useLayoutEffect, useState } from "react";
import { cardsPerRow } from "./layout.ts";

// 量 box-cards 的內寬，回傳一排放幾張。還沒量到（第一次畫、沒有 ResizeObserver）回 1。
// 寬度變了（視窗縮放、別的框展開或縮回）observer 會再回報，React 重畫。
export function useCardsPerRow(ref: RefObject<HTMLElement | null>): number {
  const [perRow, setPerRow] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el === null || typeof ResizeObserver === "undefined") return;
    setPerRow(cardsPerRow(el.clientWidth));
    const ro = new ResizeObserver((entries) => {
      const last = entries[entries.length - 1];
      setPerRow(cardsPerRow(last?.contentRect.width ?? el.clientWidth));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return perRow;
}
