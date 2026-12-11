// 鈴鐺清單的三頁視窗。純函式，不讀 DOM：列高固定，每頁多高用算的。
// 設計見 specs/bell-notifications/design.md 6.3。
export const ROW_H = 56; // 一列高度（px），CSS 的 --bell-row-h 同一個值
export const HEAD_H = 28; // 一個日期標題的高度，--bell-head-h
export const FOOT_H = 40; // 清單底端「讀取中」或「失敗」那一列，--bell-foot-h

// 視窗下緣離最後一頁底端不到這麼多列，就要讀下一頁。
const NEAR_END_ROWS = 5;

export interface PageLayout {
  top: number;
  height: number;
  heads: number;
}

// 標題在日期換的那一列之前出現，跨頁時看上一頁最後一筆（空頁跳過）。
export function pageOffsets(
  pages: readonly (readonly { at: string }[])[],
  dayKey: (at: string) => string,
): PageLayout[] {
  const out: PageLayout[] = [];
  let top = 0;
  let prev: string | null = null;
  for (const p of pages) {
    let heads = 0;
    for (const item of p) {
      const k = dayKey(item.at);
      if (k !== prev) heads += 1;
      prev = k;
    }
    const height = p.length * ROW_H + heads * HEAD_H;
    out.push({ top, height, heads });
    top += height;
  }
  return out;
}

// 視窗上緣落在哪一頁，就是 current；要畫 current 與前後各一頁。
export function windowFor(
  layout: readonly PageLayout[],
  scrollTop: number,
  viewportH: number,
  next: string | null,
): { current: number; render: number[]; wantNext: boolean } {
  if (layout.length === 0) return { current: 0, render: [], wantNext: false };
  let current = 0;
  if (viewportH > 0) {
    for (let i = 0; i < layout.length; i++) {
      if (layout[i]!.top <= scrollTop) current = i;
      else break;
    }
  }
  const render = [current - 1, current, current + 1].filter((i) => i >= 0 && i < layout.length);
  const last = layout[layout.length - 1]!;
  const wantNext = next !== null && last.top + last.height - (scrollTop + viewportH) < NEAR_END_ROWS * ROW_H;
  return { current, render, wantNext };
}

// 量到的頁高與算的不同時，補多少 scrollTop。只在那一頁在視窗上方時才補。
export function anchorDelta(before: number, after: number, pageIsAboveViewport: boolean): number {
  return pageIsAboveViewport ? after - before : 0;
}
