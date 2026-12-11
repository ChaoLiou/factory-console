export { hhmm } from "../quota/api.ts";

export function formatCost(n: number): string {
  return `$${n.toFixed(2)}`;
}

export function formatTokens(n: number): string {
  return `${Math.round(n).toLocaleString("en-US")} tokens`;
}

// 比平均多或少幾 %，四捨五入到整數。平均 ≤ 0 沒有可比的，回 null。
export function percentVsAvg(today: number, avg: number): string | null {
  if (!(avg > 0)) return null;
  const p = Math.round(((today - avg) / avg) * 100);
  return `${p > 0 ? "+" : ""}${p}%`;
}
