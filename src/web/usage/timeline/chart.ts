// 手寫 SVG 的座標換算。圖高固定，viewBox 固定，切換不跳。

export interface Frame {
  w: number;
  h: number;
  l: number;
  r: number;
  t: number;
  b: number;
}

export const frameOf = (w: number, h: number): Frame => ({ w, h, l: 48, r: 10, t: 12, b: 24 });

export interface Domain {
  from: number;
  to: number;
}

export function xOf(f: Frame, d: Domain, at: number): number {
  const span = d.to - d.from;
  if (!(span > 0)) return f.l;
  const x = f.l + ((at - d.from) / span) * (f.w - f.l - f.r);
  return Math.min(f.w - f.r, Math.max(f.l, x));
}

export function yOf(f: Frame, v: number, max: number): number {
  const m = max > 0 ? max : 1;
  const y = f.h - f.b - (v / m) * (f.h - f.t - f.b);
  return Math.min(f.h - f.b, Math.max(f.t, y));
}

// 軸上限留一點空，數字不會剛好頂到框。全是 0 或空的給 1。
export function niceMax(values: number[], floor = 0): number {
  let m = floor;
  for (const v of values) if (Number.isFinite(v) && v > m) m = v;
  return m > 0 ? m * 1.1 : 1;
}

export interface Seg {
  at: number;
  v: number;
}

// 折線的 path。null 點與缺值把線斷開，不連過去。
export function pathOf(f: Frame, d: Domain, max: number, pts: (Seg | null)[]): string {
  let out = "";
  let pen = false;
  for (const p of pts) {
    if (p === null) {
      pen = false;
      continue;
    }
    out += `${pen ? "L" : "M"}${xOf(f, d, p.at).toFixed(1)},${yOf(f, p.v, max).toFixed(1)} `;
    pen = true;
  }
  return out.trim();
}

// 階梯：每個點維持到下一個點，斷開（null）處不畫。
export function stepPathOf(f: Frame, d: Domain, max: number, pts: ({ at: number; v: number } | null)[]): string {
  let out = "";
  let prev: { at: number; v: number } | null = null;
  for (const p of pts) {
    if (p === null) {
      prev = null;
      continue;
    }
    const x = xOf(f, d, p.at).toFixed(1);
    const y = yOf(f, p.v, max).toFixed(1);
    if (prev === null) out += `M${x},${y} `;
    else out += `L${x},${yOf(f, prev.v, max).toFixed(1)} L${x},${y} `;
    prev = p;
  }
  return out.trim();
}

export const MARK_LABEL_LIMIT = 12;
export const MARK_LABEL_CHARS = 22;

export function truncate(s: string, n: number): string {
  const chars = Array.from(s);
  return chars.length <= n ? s : `${chars.slice(0, n).join("")}…`;
}
