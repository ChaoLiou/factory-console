import type { Comment, Station } from "../../shared/model.ts";
import { labelStation, type DispatchTable } from "./table.ts";

export interface RawComment {
  body: string;
  at: string;
  // 留言在任務上，還是在 PR 上。標題規則只認 PR 上的。
  source: "issue" | "pull";
}

// 狀態串的一項：這個狀態從什麼時候開始。
export interface StateEntry {
  label: string;
  at: string;
}

export const RISK_TITLE = "## 風險說明 — ";
export const EVIDENCE_TITLE = "## 證據 — ";

export function firstLine(body: string): string {
  return body.split(/\r?\n/, 1)[0] ?? "";
}

// design B3「留言歸到哪一站」。
// PR 上第一行是標題的，歸審查或驗證，不標推定。其他照時間落在哪個狀態的期間，標推定。
export function attributeComments(comments: RawComment[], states: StateEntry[], table: DispatchTable): Comment[] {
  const ordered = [...states].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return comments.map((c) => {
    if (c.source === "pull") {
      const line = firstLine(c.body);
      if (line.startsWith(RISK_TITLE)) return { body: c.body, at: c.at, station: "審查", presumed: false };
      if (line.startsWith(EVIDENCE_TITLE)) return { body: c.body, at: c.at, station: "驗證", presumed: false };
    }
    const t = Date.parse(c.at);
    let station: Station | null = "入口";
    for (const s of ordered) {
      if (Date.parse(s.at) > t) break;
      station = labelStation(table, s.label);
    }
    return { body: c.body, at: c.at, station, presumed: true };
  });
}
