import type { ReactNode } from "react";
import type { PullRequest, StationView, Task } from "../../shared/model.ts";
import { Merge } from "../actions/Merge.tsx";
import { ReviewPanel } from "../actions/Review.tsx";
import { StepBack } from "../actions/StepBack.tsx";
import { Triage } from "../actions/Triage.tsx";
import { Text } from "../Text.tsx";
import { formatTime } from "../time.ts";

const PR_STATIONS = new Set(["實作", "審查", "驗證", "上線"]);

const PR_STATE: Record<PullRequest["state"], string> = { open: "開著", closed: "關掉", merged: "已合併" };
const CI_STATE: Record<PullRequest["ci"], string> = {
  success: "通過",
  failure: "失敗",
  pending: "跑著",
  none: "沒有",
};

function PullInfo({ pull }: { pull: PullRequest }): ReactNode {
  return (
    <dl className="pull">
      <dt>PR</dt>
      <dd>#{pull.number}</dd>
      <dt>分支</dt>
      <dd>{pull.branch}</dd>
      <dt>狀態</dt>
      <dd>{PR_STATE[pull.state]}</dd>
      <dt>CI 狀態</dt>
      <dd>{CI_STATE[pull.ci]}</dd>
    </dl>
  );
}

// 證據與風險說明。證據區預設展開（details open），不點就看得到截圖。
function Notes({ station, pulls }: { station: string; pulls: PullRequest[] }): ReactNode {
  if (station !== "審查" && station !== "驗證") return null;
  return (
    <>
      {pulls.map((p) => {
        const note = station === "審查" ? p.risk_note : p.evidence;
        const title = station === "審查" ? "風險說明" : "證據";
        const impersonated = p.impersonated_notes.filter((n) => n.kind === title);
        return (
          <section key={p.number} className={station === "驗證" ? "evidence" : "risk-note"}>
            <details open>
              <summary>
                PR #{p.number} 的{title}
                {station === "驗證" ? (p.evidence_valid ? "（算數）" : "（不算數）") : ""}
              </summary>
              {note ? (
                <>
                  <p className="meta">{formatTime(note.at)}，commit {note.commit}</p>
                  <Text pull={p.number}>{note.body}</Text>
                </>
              ) : (
                <p>沒有{title}</p>
              )}
              {impersonated.map((n) => (
                <p key={`${n.at}-${n.actor}`} className="impersonated">
                  有一則標題像{title}的留言，但寫的人是 {n.actor}，不算數（{formatTime(n.at)}）
                </p>
              ))}
            </details>
          </section>
        );
      })}
    </>
  );
}

// task 有給的時候，這一站才有按鈕。按鈕只在本來屬於廠主的動作上：
// 分辨（回答、改判）、審查（送評論）、驗證（合併）；每一站都有退回上一個標籤。
// 實作、上線、監控三站只有退回那一顆。
export function StationPanel({
  station,
  pulls,
  task,
  onDone,
}: {
  station: StationView;
  pulls: PullRequest[];
  task?: Task;
  onDone?: () => void;
}): ReactNode {
  const done = onDone ? { onDone } : {};
  const openPulls = pulls.filter((p) => p.state === "open");
  return (
    <section className="station-panel" aria-label={`${station.station}站的資訊`}>
      <h3>
        {station.station}站{station.current ? "（現在）" : station.visited ? "（走過）" : "（沒走過）"}
      </h3>

      {task && station.station === "審查" ? openPulls.map((p) => <ReviewPanel key={p.number} pull={p} {...done} />) : null}

      {!station.visited && station.not_visited_note ? <p className="not-visited">{station.not_visited_note}</p> : null}

      <p>skill：{station.skill}</p>

      {PR_STATIONS.has(station.station) && pulls.length > 0
        ? pulls.map((p) => <PullInfo key={p.number} pull={p} />)
        : null}

      <h4>標籤事件</h4>
      {station.label_events.length === 0 ? (
        <p>沒有標籤事件</p>
      ) : (
        <ul>
          {station.label_events.map((e) => (
            <li key={`${e.at}-${e.label}-${e.action}`}>
              {formatTime(e.at)}　{e.actor}　{e.action === "labeled" ? "貼上" : "撕掉"}　{e.label}
            </li>
          ))}
        </ul>
      )}

      <h4>留言</h4>
      {station.comments.length === 0 ? (
        <p>沒有留言</p>
      ) : (
        station.comments.map((c) => (
          <article key={`${c.at}-${c.body.slice(0, 20)}`} className="comment">
            <p className="meta">
              {formatTime(c.at)}
              {c.presumed ? "　推定" : ""}
              {c.impersonated ? "　標題像但不是設定的帳號寫的" : ""}
            </p>
            <Text>{c.body}</Text>
          </article>
        ))
      )}

      <h4>派工紀錄</h4>
      {station.dispatch ? (
        <dl className="dispatch">
          <dt>簽名</dt>
          <dd>{station.dispatch.raw}</dd>
          {station.dispatch.label ? (<><dt>標籤</dt><dd>{station.dispatch.label}</dd></>) : null}
          {station.dispatch.phase ? (<><dt>phase</dt><dd>{station.dispatch.phase}</dd></>) : null}
          {station.dispatch.marks ? (<><dt>三道記號</dt><dd>{station.dispatch.marks}</dd></>) : null}
        </dl>
      ) : (
        <p>沒有派工紀錄</p>
      )}

      <h4>動作紀錄</h4>
      {station.trace === null || station.trace === undefined ? (
        <p>沒有動作紀錄</p>
      ) : (
        <pre>{typeof station.trace === "string" ? station.trace : JSON.stringify(station.trace, null, 2)}</pre>
      )}

      {/* 審查站有按鈕時，風險說明已經在上面的審查區，不再畫第二份。 */}
      {task && station.station === "審查" ? null : <Notes station={station.station} pulls={pulls} />}

      {task && station.station === "驗證" ? openPulls.map((p) => <Merge key={p.number} task={task} pull={p} {...done} />) : null}
      {task && station.station === "分辨" ? <Triage task={task} {...done} /> : null}
      {task ? <StepBack task={task} {...done} /> : null}
    </section>
  );
}
