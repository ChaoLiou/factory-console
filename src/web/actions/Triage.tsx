import { useState, type ReactNode } from "react";
import type { Task } from "../../shared/model.ts";
import { Text } from "../Text.tsx";
import { SendStatus, useSend } from "./common.tsx";

// 選項表。server 端也照這三張表擋。
export const RETRIAGE_OPTIONS = ["fac-ready", "fac-needs-spec", "fac-needs-info", "fac-needs-decision", "fac-wont-do"] as const;
export const DECISION_OPTIONS = ["fac-triage", "fac-wont-do"] as const;
export const KIND_OPTIONS = ["fac-kind-bug", "fac-kind-feature", "fac-kind-copy", "fac-kind-chore"] as const;

// 分辨站問的問題：分辨站最後一則留言。
export function triageQuestion(task: Task): string | null {
  const station = task.line.stations.find((s) => s.station === "分辨");
  const last = station?.comments.at(-1);
  return last ? last.body : null;
}

function Retriage({ task, onDone }: { task: Task; onDone: (() => void) | undefined }): ReactNode {
  const { pending, error, send } = useSend(onDone);
  const current = task.status_labels[0] ?? "";
  const options = RETRIAGE_OPTIONS.filter((o) => o !== current);
  const [to, setTo] = useState<string>(options[0] ?? "");
  return (
    <div className="retriage">
      <label>
        改判狀態
        <select value={to} onChange={(e) => setTo(e.target.value)}>
          {options.map((o) => (
            <option key={o} value={o}>{o}</option>
          ))}
        </select>
      </label>
      <button
        type="button"
        disabled={pending || to === ""}
        onClick={() => void send(`/api/tasks/${task.number}/status`, { to, seen: task.status_labels })}
      >
        改判狀態
      </button>
      <SendStatus pending={pending} error={error} />
    </div>
  );
}

function ChangeKind({ task, onDone }: { task: Task; onDone: (() => void) | undefined }): ReactNode {
  const { pending, error, send } = useSend(onDone);
  const options = KIND_OPTIONS.filter((o) => !task.kind_labels.includes(o));
  const [to, setTo] = useState<string>(options[0] ?? "");
  return (
    <div className="change-kind">
      <label>
        改判類型
        <select value={to} onChange={(e) => setTo(e.target.value)}>
          {options.map((o) => (
            <option key={o} value={o}>{o}</option>
          ))}
        </select>
      </label>
      <button
        type="button"
        disabled={pending || to === "" || task.kind_labels.length > 1}
        onClick={() => void send(`/api/tasks/${task.number}/kind`, { to, seen: task.kind_labels })}
      >
        改判類型
      </button>
      <SendStatus pending={pending} error={error} />
    </div>
  );
}

function Answer({ task, onDone }: { task: Task; onDone: (() => void) | undefined }): ReactNode {
  const [text, setText] = useState("");
  const { pending, error, send } = useSend(onDone);
  const question = triageQuestion(task);
  return (
    <div className="answer">
      <h4>分辨站的提問</h4>
      {question === null ? <p>找不到分辨站的提問</p> : <Text>{question}</Text>}
      <textarea aria-label="回答" value={text} onChange={(e) => setText(e.target.value)} />
      <button
        type="button"
        disabled={pending || text.trim() === ""}
        onClick={() => void send(`/api/tasks/${task.number}/answer`, { body: text, seen: task.status_labels })}
      >
        送出回答
      </button>
      <SendStatus pending={pending} error={error} />
    </div>
  );
}

function Decide({ task, onDone }: { task: Task; onDone: (() => void) | undefined }): ReactNode {
  const { pending, error, send } = useSend(onDone);
  return (
    <div className="decide">
      <h4>等你決定</h4>
      {DECISION_OPTIONS.map((o) => (
        <button
          key={o}
          type="button"
          disabled={pending}
          onClick={() => void send(`/api/tasks/${task.number}/status`, { to: o, seen: task.status_labels })}
        >
          {o === "fac-triage" ? "送回分辨（fac-triage）" : "不做（fac-wont-do）"}
        </button>
      ))}
      <SendStatus pending={pending} error={error} />
    </div>
  );
}

// 分辨站的面板：回答、決定、改判。只有開著的任務有。
export function Triage({ task, onDone }: { task: Task; onDone?: () => void }): ReactNode {
  if (task.state !== "open" || task.line.anomaly || task.status_labels.length !== 1) return null;
  const current = task.status_labels[0];
  return (
    <div className="triage">
      {current === "fac-needs-info" ? <Answer task={task} onDone={onDone} /> : null}
      {current === "fac-needs-decision" ? <Decide task={task} onDone={onDone} /> : null}
      {current !== "fac-needs-decision" ? <Retriage task={task} onDone={onDone} /> : null}
      <ChangeKind task={task} onDone={onDone} />
    </div>
  );
}
