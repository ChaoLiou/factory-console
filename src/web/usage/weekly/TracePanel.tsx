import type { ReactNode } from "react";
import type { WeeklyTrace } from "../../../shared/model.ts";
import { REASON_TEXT } from "../../../shared/weekly-rules.ts";
import { shortTime } from "./format.ts";

// 追查的摘要字樣（展開鈕上的字）。
export function traceSummary(t: WeeklyTrace): string {
  switch (t.kind) {
    case "tasks":
      return `${t.rows.length} 筆`;
    case "spans":
      return `${t.rows.length} 段`;
    case "changes":
      return `${t.log.length + (t.commits?.length ?? 0)} 項`;
    case "where":
    case "none":
      return "說明";
  }
}

function goWhere(e: { preventDefault: () => void }): void {
  // 網址的 hash 是路由，不能改成錨點；用捲動。
  e.preventDefault();
  document.getElementById("where-section")?.scrollIntoView?.({ behavior: "smooth", block: "start" });
}

// 追查名單：全部列出、不截成「另 N 筆」，在框內捲動。
export function TracePanel({ id, trace, repo }: { id: string; trace: WeeklyTrace; repo: string }): ReactNode {
  let rows: ReactNode;
  switch (trace.kind) {
    case "tasks":
      rows = trace.rows.map((r, i) => (
        <div key={`${r.task}:${i}`} className="wk-row">
          <a href={`#/task/${r.task}`}>#{r.task}</a>　{r.value}
        </div>
      ));
      break;
    case "spans":
      rows = trace.rows.map((r, i) => (
        <div key={i} className="wk-row">
          {shortTime(r.from)} 至 {shortTime(r.to)}　{REASON_TEXT[r.reason]}
          {r.share_pct === null ? "" : `　${r.share_pct}%`}
        </div>
      ));
      break;
    case "changes":
      rows = (
        <>
          {trace.log.map((l, i) => (
            <div key={`l${i}`} className="wk-row" title={`${l.date}　${l.title}`}>
              {l.date}　{l.title}
            </div>
          ))}
          {trace.commits === null ? (
            <div className="wk-row">commit 讀不到，只列帳本</div>
          ) : (
            trace.commits.map((c) => (
              <div key={c.sha} className="wk-row">
                {shortTime(c.at)}　commit{" "}
                <a href={`https://github.com/${repo}/commit/${c.sha}`} target="_blank" rel="noopener noreferrer">
                  {c.sha.slice(0, 7)}
                </a>
              </div>
            ))
          )}
        </>
      );
      break;
    case "where":
      rows = (
        <div className="wk-row">
          <a href="#where-section" onClick={goWhere}>
            {trace.label}
          </a>
        </div>
      );
      break;
    case "none":
      rows = <div className="wk-row">{trace.label}</div>;
      break;
  }
  return (
    <div id={id} className="wk-trace" tabIndex={0} role="region" aria-label={trace.label}>
      {trace.kind === "tasks" || trace.kind === "spans" || trace.kind === "changes" ? (
        <div className="wk-trace-label">{trace.label}</div>
      ) : null}
      {rows}
    </div>
  );
}
