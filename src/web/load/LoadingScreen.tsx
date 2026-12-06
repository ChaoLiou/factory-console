import { useEffect, useState, type ReactNode } from "react";
import type { GlossaryEntry, LoadKey } from "../../shared/model.ts";
import { InlineText } from "../detail/inline-text.tsx";
import { useGlossary } from "../detail/useGlossary.ts";
import { BLOCKING, type LoadLine, type LoadState } from "./useLoad.ts";

// 名稱與說明是廠主的話，寫死在畫面。照 specs/console-loading/ui/loading.html。
const TEXT: Record<LoadKey, { name: string; sub: string }> = {
  console: { name: "控制台設定", sub: "看哪個 repo、有沒有 GitHub 權杖" },
  tasks: { name: "任務清單", sub: "GitHub 上的每一筆任務" },
  pulls: { name: "PR 與 CI 狀態", sub: "每個 PR 的審查、留言、CI" },
  specs: { name: "規格檔案", sub: "specs/ 底下的每一份文件" },
  traces: { name: "動作紀錄", sub: "筆電上的動作紀錄檔" },
  timeline: { name: "每筆任務走過的路", sub: "每一筆任務的標籤與留言" },
  relations: { name: "任務之間的關係", sub: "拆分、先後、衍生" },
};

const FAIL_NOTE = "有一項讀失敗，控制台停在這裡。原因在紅色那一行下面。修好之後，重新整理瀏覽器再試一次。";

const fmt = (n: number): string => n.toLocaleString("en-US");
const secs = (ms: number): string => `${(Math.max(0, ms) / 1000).toFixed(1)}s`;

// 整體百分比：擋住進入的四行。done 算 1，有筆數的算 done／total，其他算 0。
export function percentOf(state: LoadState): number {
  const blocking = state.lines.filter((l) => BLOCKING.has(l.key));
  const part = blocking.map((l) => (l.state === "done" ? 1 : l.total ? (l.done ?? 0) / l.total : 0));
  return Math.floor((part.reduce((a, b) => a + b, 0) / blocking.length) * 100);
}

function meta(l: LoadLine, failed: boolean, now: number): string {
  const t = l.runAt === null ? "" : secs((l.endAt ?? now) - l.runAt);
  const withTotal = l.total !== null;
  if (l.state === "run") return withTotal ? `${fmt(l.done ?? 0)}／${fmt(l.total!)}　${t}` : t;
  if (l.state === "done") return `${withTotal ? `${fmt(l.total!)} 筆　` : ""}${t}`;
  if (l.state === "fail") return `${withTotal ? `失敗於 ${fmt(l.done ?? 0)}／${fmt(l.total!)}` : "失敗"}　${t}`;
  return failed ? "沒有讀" : "等待";
}

const ICON: Record<LoadLine["state"], string> = { wait: "·", run: "◐", done: "✓", fail: "✗" };

function Row(props: { line: LoadLine; failed: boolean; now: number }): ReactNode {
  const { line, failed, now } = props;
  const text = TEXT[line.key];
  return (
    <div className={`load-row ${line.state}`} role="listitem" data-key={line.key}>
      <span className={`ic${line.state === "run" ? " spin" : ""}`}>{ICON[line.state]}</span>
      <span className="name">
        {text.name}
        {line.key === "relations" ? <span className="tag">進去之後繼續讀</span> : null}
        <span className="sub">{text.sub}</span>
      </span>
      <span className="meta">{meta(line, failed, now)}</span>
      {line.state === "fail" && line.reason !== null ? <div className="why">{line.reason}</div> : null}
    </div>
  );
}

// 每 100 毫秒重畫，讓秒數在走。失敗之後不用再走，但留著也沒壞處。
function useNow(stop: boolean): number {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (stop) return;
    const id = setInterval(() => setNow(performance.now()), 100);
    return () => clearInterval(id);
  }, [stop]);
  return now;
}

// CONTEXT.md 的 `### 中文 (english)` 解析成兩筆、同一條定義，前後相鄰。提示裡合成一筆。
function mergePairs(entries: GlossaryEntry[]): { term: string; definition: string }[] {
  const out: { terms: string[]; definition: string }[] = [];
  for (const e of entries) {
    const last = out[out.length - 1];
    if (last && last.definition === e.definition) last.terms.push(e.term);
    else out.push({ terms: [e.term], definition: e.definition });
  }
  return out.map(({ terms, definition }) => ({
    term: terms.length > 1 ? `${terms[0]}（${terms.slice(1).join("、")}）` : terms[0]!,
    definition,
  }));
}

function Tip(): ReactNode {
  const glossary = useGlossary();
  const [i, setI] = useState(0);
  const entries =
    glossary.phase === "ok" ? mergePairs(glossary.entries.filter((e) => e.source === "CONTEXT.md")) : [];
  const count = entries.length;
  useEffect(() => {
    if (count < 2) return;
    const id = setInterval(() => setI((x) => x + 1), 4000);
    return () => clearInterval(id);
  }, [count]);
  if (count === 0) return null;
  const e = entries[i % count]!;
  return (
    <div className="tip">
      <b>{e.term}</b>　<InlineText text={e.definition} />
    </div>
  );
}

export function LoadingScreen(props: { state: LoadState }): ReactNode {
  const { state } = props;
  const now = useNow(state.failed);
  const pct = percentOf(state);
  return (
    <div className={`loading-screen${state.failed ? " failed-state" : ""}`}>
      <div className="load-box">
        <div className="brand">factory-console</div>
        <h1>{state.failed ? "讀取失敗" : "正在讀取工廠"}</h1>
        <div className="repo">{state.repo ?? ""}</div>
        <div className={`progress${state.failed ? " failed" : ""}`}>
          <i style={{ width: `${pct}%` }} />
        </div>
        <div className="pct">
          <strong>{pct}%</strong>
          <span>{((now - state.startedAt) / 1000).toFixed(1)} 秒</span>
        </div>
        <div className="load-list" role="list">
          {state.lines.map((l) => (
            <Row key={l.key} line={l} failed={state.failed} now={now} />
          ))}
        </div>
        {state.failed ? <div className="failnote">{FAIL_NOTE}</div> : null}
        <Tip />
      </div>
    </div>
  );
}
