import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { MAP_HEIGHT, MAP_WIDTH } from "../map/layout.ts";

export const MIN_SCALE = 0.6;
export const MAX_SCALE = 1;
// 圖下緣與視窗下緣之間留的空隙（像素）。
const BOTTOM_GAP = 16;

// k = min(可用寬 / 1400, 可用高 / 970)，夾在 0.6 到 1。
// 可用高 = 視窗高 − 縮放層頂端 − 16。
export function scaleFor(availWidth: number, viewportHeight: number, top: number): number {
  const availHeight = viewportHeight - top - BOTTOM_GAP;
  const k = Math.min(availWidth / MAP_WIDTH, availHeight / MAP_HEIGHT);
  if (!Number.isFinite(k)) return MAX_SCALE;
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, k));
}

// 縮放層：包住 .map-canvas。canvas 的寬高與每一框的位置、大小不動，縮放只在外面。
// 用 React 的 style 屬性（寫在 CSSOM），不插樣式標籤，Content-Security-Policy 不動。
// 比例到 0.6 就不再縮，外層的 .map-scroll 橫向捲動。
export function ScaledMap({ children }: { children: ReactNode }): ReactNode {
  const scroller = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(MAX_SCALE);

  const measure = useCallback((): void => {
    const el = scroller.current;
    if (el === null) return;
    const rect = el.getBoundingClientRect();
    // 頂端用文件座標，頁面捲過一點也不會讓比例亂跳。
    const next = scaleFor(rect.width, window.innerHeight, rect.top + window.scrollY);
    setK((cur) => (cur === next ? cur : next));
  }, []);

  useLayoutEffect(() => {
    measure();
    const el = scroller.current;
    const ro = typeof ResizeObserver === "undefined" || el === null ? null : new ResizeObserver(measure);
    if (ro !== null && el !== null) ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [measure]);

  return (
    <div className="map-scroll" ref={scroller}>
      <div className="map-scaled" style={{ width: MAP_WIDTH * k, height: MAP_HEIGHT * k }}>
        <div className="map-scale-inner" style={{ transform: `scale(${k})`, transformOrigin: "top left" }}>
          {children}
        </div>
      </div>
    </div>
  );
}
