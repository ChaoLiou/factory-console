import { useEffect, useState, type ReactNode } from "react";
import type { GlossaryEntry } from "../../shared/model.ts";
import { InlineText } from "../detail/inline-text.tsx";
import { useGlossary } from "../detail/useGlossary.ts";
import { Details, fmt, ICON, TEXT } from "./Details.tsx";
import { BLOCKING, LOAD_KEYS, type LoadLine, type LoadState } from "./useLoad.ts";

const FAIL_NOTE = "有一項讀失敗，控制台停在這裡。原因在紅色那一行下面。修好之後，重新整理瀏覽器再試一次。";

// 整體百分比：擋住進入的四行。done 算 1，有筆數的算 done／total，其他算 0。
export function percentOf(state: LoadState): number {
  const blocking = state.lines.filter((l) => BLOCKING.has(l.key));
  const part = blocking.map((l) => (l.state === "done" ? 1 : l.total ? (l.done ?? 0) / l.total : 0));
  if (blocking.length === 0) return 0;
  return Math.floor((part.reduce((a, b) => a + b, 0) / blocking.length) * 100);
}

// 正在讀的那一項：第一個 run（順序照 LOAD_KEYS）；沒有就取 endAt 最大的 done；lines 空的回 undefined。
export function currentLine(lines: LoadLine[]): LoadLine | undefined {
  const running = lines
    .filter((l) => l.state === "run")
    .sort((a, b) => LOAD_KEYS.indexOf(a.key) - LOAD_KEYS.indexOf(b.key))[0];
  if (running) return running;
  let last: LoadLine | undefined;
  for (const l of lines) {
    if (l.state === "done" && l.endAt !== null && (last === undefined || l.endAt > (last.endAt ?? -Infinity))) last = l;
  }
  return last;
}

function countText(l: LoadLine): string {
  if (l.total === null) return "";
  return l.state === "done" ? `${fmt(l.total)} 筆` : `${fmt(l.done ?? 0)}／${fmt(l.total)}`;
}

function Now(props: { line: LoadLine }): ReactNode {
  const { line } = props;
  const text = TEXT[line.key];
  return (
    <div className="now">
      <span className={`ic${line.state === "run" ? " spin" : ""}`}>{ICON[line.state]}</span>
      <span className="nm">{text.name}</span>
      <span className="sub">{text.sub}</span>
      <span className="cnt">{countText(line)}</span>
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
  const current = currentLine(state.lines);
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
        {current ? <Now line={current} /> : null}
        <Details lines={state.lines} failed={state.failed} now={now} />
        {state.failed ? <div className="failnote">{FAIL_NOTE}</div> : null}
        <Tip />
      </div>
    </div>
  );
}
