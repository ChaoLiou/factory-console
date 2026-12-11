import type { UsageResponse } from "../../shared/model.ts";

export type StatusKind = "running" | "warning" | "error" | "idle";

export interface StatusLine {
  text: string;
  kind: StatusKind;
}

// waitingCount 是 null：任務清單讀不到。
// 順序：讀不到的塊 > 冷卻 > 工人 > 等你 > 閒置。讀不到不畫成閒置。
export function statusLine(input: {
  cooldown: UsageResponse["cooldown"];
  workers: Pick<UsageResponse["workers"], "ok" | "runs">;
  waitingCount: number | null;
}): StatusLine {
  const { cooldown, workers, waitingCount } = input;
  const broken: string[] = [];
  if (!cooldown.ok) broken.push("冷卻");
  if (!workers.ok) broken.push("派工紀錄");
  if (broken.length > 0) return { text: `${broken.join("、")}讀不到`, kind: "error" };
  if (cooldown.minutes_left > 0) return { text: `冷卻中，還要 ${cooldown.minutes_left} 分鐘`, kind: "error" };
  if (workers.runs.length > 0) return { text: `工廠在動，${workers.runs.length} 個工人在跑`, kind: "running" };
  if (waitingCount === null) return { text: "任務清單讀不到", kind: "error" };
  if (waitingCount > 0) return { text: `${waitingCount} 筆在等你`, kind: "warning" };
  return { text: "閒置，沒有工人在跑，也沒有任務在等你", kind: "idle" };
}
