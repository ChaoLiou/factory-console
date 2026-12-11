import { UnstyledButton } from "@mantine/core";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { SkippedEntry } from "../../shared/skipped.ts";
import { SkippedBell } from "../icons/index.ts";
import { Icon } from "../icons/Icon.tsx";
import { hasUnread } from "../../shared/skipped.ts";
import { OfParent, useSubtask } from "../relations/SubtaskContext.tsx";
import { readSeen, writeSeen } from "./skipStore.ts";

// ISO 字串的 UTC 欄位，畫成 MM/DD HH:mm。不經過瀏覽器時區，預覽才穩定。
function fmtTime(at: string): string {
  const m = /^\d{4}-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(at);
  return m === null ? at : `${m[1]}/${m[2]} ${m[3]}:${m[4]}`;
}

function BellItem({ s }: { s: SkippedEntry }): ReactNode {
  const v = useSubtask(s);
  return (
    <div className="bell-item">
      <div className="bell-line">
        <a href={`#/task/${s.number}`}>#{s.number}</a>
        {v.of === null ? null : (
          <>
            {" "}
            <OfParent of={v.of} link={false} />
          </>
        )}{" "}
        {v.shown === "" ? "（沒有標題）" : v.shown} · {s.gate}
      </div>
      <div className="bell-meta">
        {s.reason} · <span className="bell-time">{fmtTime(s.at)}</span>
      </div>
    </div>
  );
}

// 跳過的通知。只讀 skipped，自己的狀態只有「展開沒」。沒有事件送出去，不改任何任務。
export function Bell({ skipped, badge = false }: { skipped: readonly SkippedEntry[]; badge?: boolean }): ReactNode {
  const [opened, setOpened] = useState(false);
  const [seen, setSeen] = useState<string | null>(readSeen);
  const unread = badge && hasUnread(skipped, seen);

  // 只在打開那一下標已讀。開著時進來新的，紅點再亮，關掉再開才算已讀（設計 6.4）。
  const toggle = (): void => {
    if (!opened && badge && skipped.length > 0) {
      const latest = skipped.reduce((m, e) => (e.at > m ? e.at : m), skipped[0]!.at);
      setSeen(latest);
      writeSeen(latest);
    }
    setOpened((o) => !o);
  };
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!opened) return;
    const onDown = (e: MouseEvent | TouchEvent): void => {
      if (root.current !== null && !root.current.contains(e.target as Node)) setOpened(false);
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== "Escape") return;
      setOpened(false);
      button.current?.focus();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [opened]);

  return (
    <div className="bell" ref={root}>
      <UnstyledButton
        ref={button}
        type="button"
        className="bell-button round-btn"
        aria-label="跳過的通知"
        aria-haspopup="true"
        aria-expanded={opened}
        onClick={toggle}
      >
        <Icon of={SkippedBell} size={18} />
        {unread ? (
          <>
            <span className="bell-dot" aria-hidden="true" />
            <span className="visually-hidden">有未讀</span>
          </>
        ) : null}
      </UnstyledButton>
      {opened ? (
        <div className="bell-list">
          {skipped.length === 0 ? (
            <div className="bell-empty">沒有跳過的通知</div>
          ) : (
            skipped.map((s) => <BellItem key={`${s.number}:${s.gate}`} s={s} />)
          )}
        </div>
      ) : null}
    </div>
  );
}
