import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { CONTAINER_LOG_LINES } from "../../shared/container-rules.ts";
import type { ContainerLog } from "../../shared/model.ts";
import { formatTime } from "../time.ts";

// 離底這麼多像素以內，算「貼在最下面」。
export const PIN_TOLERANCE_PX = 8;

export function isPinnedToBottom(
  el: { scrollTop: number; clientHeight: number; scrollHeight: number },
  tolerance = PIN_TOLERANCE_PX,
): boolean {
  return el.scrollHeight - el.scrollTop - el.clientHeight <= tolerance;
}

// 高度固定、自己捲動，不推開頁面上的按鈕。長行在區內換行，不撐寬。
const LOG_STYLE: CSSProperties = {
  height: 260,
  overflow: "auto",
  whiteSpace: "pre-wrap",
  overflowWrap: "anywhere",
  fontFamily: "ui-monospace, Menlo, Consolas, monospace",
};

function Lines({ name, lines }: { name: string; lines: { at: string | null; text: string }[] }): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  // 重讀之前貼在最下面，重讀之後才捲到最下面；往上捲著看就不動。
  const pinned = useRef(true);
  useLayoutEffect(() => {
    const el = box.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [lines]);
  return (
    <div
      ref={box}
      className="log-view"
      role="log"
      tabIndex={0}
      aria-label={`${name} 的 log`}
      style={LOG_STYLE}
      onScroll={(e) => {
        pinned.current = isPinnedToBottom(e.currentTarget);
      }}
    >
      {lines.length === 0 ? (
        <span className="log-dim">還沒有輸出</span>
      ) : (
        lines.map((l, i) => (
          <div key={i} className="log-line">
            <span className="log-at" data-log-at={l.at === null ? "" : formatTime(l.at)}>
              {l.at === null ? "" : `${formatTime(l.at)} `}
            </span>
            {l.text}
          </div>
        ))
      )}
    </div>
  );
}

export function LogView({ name, log }: { name: string; log: ContainerLog }): ReactNode {
  if (log.status === "unreadable") {
    return (
      <div className="log-error" role="alert">
        <p className="container-err">log 讀不到：{log.reason}</p>
        <p className="container-meta">狀態讀到了，log 沒讀到。</p>
      </div>
    );
  }
  const cut = log.total_exceeds || log.total > log.lines.length;
  const note = cut
    ? `只顯示最後 ${CONTAINER_LOG_LINES} 行，共${log.total_exceeds ? "不只 " : " "}${log.total} 行`
    : log.lines.length === 0
      ? null
      : `共 ${log.total} 行`;
  return (
    <>
      {note === null ? null : <p className="container-meta">{note}</p>}
      <Lines name={name} lines={log.lines} />
    </>
  );
}
