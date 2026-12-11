import type { ReactNode } from "react";
import { OfParent, useSubtask } from "./SubtaskContext.tsx";

// 任務頁與決定頁的標題行：`#N 標題`，子任務後面接可點的 `of #M 主任務標題`。
// 不是子任務、或關係讀不到時，回傳與改之前逐字相同的字串。
// title 屬性放完整原標題（Req 6.8）。一律當文字節點放。
export function TitleLine({ number, title }: { number: number; title: string }): ReactNode {
  const view = useSubtask({ number, title });
  if (view.of === null) return `#${number}　${title}`;
  return (
    <span className="title-line" title={view.full}>
      <span className="title-line-text">{`#${number}　${view.shown}`}</span>
      <OfParent of={view.of} link showTitle />
    </span>
  );
}
