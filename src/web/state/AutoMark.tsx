import type { ReactNode } from "react";
import { compareWaiting, taskHandling, type Handling, type HandlingCtx } from "../../shared/handling.ts";
import type { Task } from "../../shared/model.ts";
import { Icon } from "../icons/Icon.tsx";
import { Refresh } from "../icons/index.ts";

// 每一筆待決定右邊那一句說明：三種都畫。意思靠文字節點，不靠顏色。
// 樣式的 flex-shrink: 0 在 styles.css 的 .auto-mark，標題截斷時說明不被擠掉，說明自己不截斷。
// 檔名沿用 AutoMark，元件改名 HandlingNote。判法見 specs/decide-three-groups/design.md 6.3。
export const PARKED_NOTE = "說開始就會跑，不急";

export const HANDLING_NAME: Record<Handling, string> = {
  owner: "要你介入",
  parked: "待開工",
  auto: "代處理",
};

const CELL_NAME: Record<string, string> = {
  requirements: "需求",
  design: "設計",
  tasks: "拆任務",
  review: "審查",
  verify: "驗證",
};

export interface NoteText {
  // owner 那一句：要廠主做什麼。
  what: string;
  // auto 那一句：卡在哪一關。
  gate: string;
}

// 從已載入的 Task 取兩句要用的字，不發請求。
export function noteText(task: Task): NoteText {
  const items = task.line?.waiting_items ?? [];
  const first = items[0];
  const box = task.place?.box ?? "";
  const gate = first?.cell !== undefined ? (CELL_NAME[first.cell] ?? box) : box;
  let what: string;
  if (task.status_labels.includes("fac-needs-info")) what = "補充資料";
  else if (task.status_labels.includes("fac-needs-decision")) what = "裁決";
  else if (first?.gate !== undefined) what = `核准${CELL_NAME[first.gate] ?? ""}`;
  else if ((task.line?.waiting ?? []).length > 0) what = task.line.waiting.join("；");
  else what = box === "" ? "要你處理" : `在${box}等你`;
  return { what, gate: gate === "" ? "關卡" : gate };
}

export function HandlingNote({
  handling,
  what = "要你處理",
  gate = "關卡",
  label,
}: {
  handling: Handling;
  what?: string;
  gate?: string;
  // 待決定卡的輪播與頁內提示（第 4 塊才改）沒有關卡名，沿用「代處理」短標。
  label?: string;
}): ReactNode {
  const text = label ?? (handling === "owner" ? what : handling === "parked" ? PARKED_NOTE : `卡在${gate}，派工會自動過`);
  return (
    <span
      className={`auto-mark handling-note handling-note-${handling}`}
      data-handling-note={handling}
      {...(handling === "auto" ? { "data-auto-mark": "" } : {})}
    >
      {handling === "auto" ? <Icon of={Refresh} size={14} /> : null}
      {text}
    </span>
  );
}

// 一筆任務的說明。待決定那一區、手機首頁、決定頁頭用。
export function TaskHandlingNote({ task, handling }: { task: Task; handling: Handling }): ReactNode {
  const t = noteText(task);
  return <HandlingNote handling={handling} what={t.what} gate={t.gate} />;
}

export const SECTIONS: { handling: Handling; title: string }[] = [
  { handling: "owner", title: "要你介入" },
  { handling: "parked", title: "待開工，等你說開始" },
  { handling: "auto", title: "代處理，不用管" },
];

// 以同一個比較函式排好，再依三種分組。三組都在，沒有的是空陣列。
export function groupWaiting(tasks: Task[], ctx: HandlingCtx): Record<Handling, Task[]> {
  const out: Record<Handling, Task[]> = { owner: [], parked: [], auto: [] };
  for (const t of [...tasks].sort(compareWaiting(ctx))) out[taskHandling(t, ctx)].push(t);
  return out;
}

export function SectionHead({ handling, count }: { handling: Handling; count: number }): ReactNode {
  const title = SECTIONS.find((s) => s.handling === handling)!.title;
  return (
    <h3 className={`handling-sec handling-sec-${handling}`} data-handling-section={handling}>
      <span className="handling-sec-title">{title}</span>
      <span className="handling-sec-count num-tabular">{count} 筆</span>
    </h3>
  );
}
