import type { Verdict } from "../../../shared/model.ts";

// verdict 對到顏色 class。只有 better 用藍；pass 與 plain 是一般文字色，沒有色 class。
// worse 與 over 同色（紅）。unknown 灰。
export function verdictColorClass(v: Verdict | undefined): string {
  switch (v) {
    case "over":
    case "worse":
      return "wk-red";
    case "watch":
      return "wk-yellow";
    case "better":
      return "wk-blue";
    case "unknown":
      return "wk-gray";
    default:
      return "";
  }
}

// 一段字的 class：數字用等寬粗，verdict 上色。
export function segClass(seg: { num?: true; verdict?: Verdict }): string {
  return [seg.num ? "wk-num" : "", verdictColorClass(seg.verdict)].filter((c) => c !== "").join(" ");
}

// 「所以」那一格：過關與有判斷的字用粗，顏色由 verdict 決定。
export function soClass(v: Verdict): string {
  return ["wk-j", verdictColorClass(v)].filter((c) => c !== "").join(" ");
}

export const LEGEND: { verdict: Verdict; text: string }[] = [
  { verdict: "over", text: "紅＝超過標準或變差" },
  { verdict: "watch", text: "黃＝要注意" },
  { verdict: "better", text: "藍＝變好" },
  { verdict: "unknown", text: "灰＝沒有資料或不能判斷" },
];

const pad = (n: number): string => String(n).padStart(2, "0");

// 時間：MM-DD HH:mm（本機時區）。壞的時間回空字串。
export function shortTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// 日期範圍：YYYY-MM-DD HH:mm。
export function fullTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${shortTime(iso)}`;
}

// 時數：一位小數，加「小時」。
export function hoursText(ms: number): string {
  return `${(ms / 3_600_000).toFixed(1)} 小時`;
}
