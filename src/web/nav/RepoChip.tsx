import { UnstyledButton } from "@mantine/core";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { Console } from "../../shared/model.ts";
import { NO_CREDENTIAL } from "../Home.tsx";
import { UpdatedAt } from "../poll/UpdatedAt.tsx";
import type { Route } from "../route.ts";
import { formatClock } from "../time.ts";
import { repoInitials } from "./repoInitials.ts";
import type { PollView } from "./TopBar.tsx";

export const NO_DATA = "還沒有資料";
export const HAS_CREDENTIAL = "有憑證，按鈕會送出";

// 開的來源三種：滑鼠移上去、鍵盤聚焦、點一下。點開（pinned）之後滑鼠移開不收。
interface Opening {
  hover: boolean;
  focus: boolean;
  pinned: boolean;
}
const CLOSED: Opening = { hover: false, focus: false, pinned: false };

// repo 收成一顆圓形縮寫按鈕（與鈴鐺同大）。憑證狀態與更新時間在浮層裡，平常不畫。
// 浮層只顯示文字，不放會送出事件的按鈕。
// Console.repo 是空字串視同沒資料，和 info === null 同一條路。
export function RepoChip({ info, route, poll }: { info: Console | null; route: Route; poll?: PollView | undefined }): ReactNode {
  const [o, setO] = useState<Opening>(CLOSED);
  const root = useRef<HTMLSpanElement>(null);
  const popId = useId();
  const data = info !== null && info.repo !== "" ? info : null;
  const open = data !== null && (o.hover || o.focus || o.pinned);

  // 沒資料就把開關狀態收回去，資料回來時不會自己彈開。
  useEffect(() => {
    if (data === null) setO(CLOSED);
  }, [data === null]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: Event): void => {
      if (root.current !== null && e.target instanceof Node && !root.current.contains(e.target)) setO(CLOSED);
    };
    const esc = (e: KeyboardEvent): void => {
      if (e.key === "Escape") setO(CLOSED);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  if (data === null) {
    return (
      <span className="repo-chip" data-top="repo-slot" ref={root}>
        <UnstyledButton type="button" className="repo-chip-button repo-chip-empty round-btn" data-top="repo" disabled />
      </span>
    );
  }

  let updated: ReactNode;
  if (poll !== undefined && route.page === "home") {
    updated = <UpdatedAt lastOk={poll.lastOk} intervalMs={poll.intervalMs} stale={poll.stale} />;
  } else {
    updated = <span>{`${formatClock(data.now)} 更新`}</span>;
  }

  return (
    <span
      className="repo-chip"
      data-top="repo-slot"
      ref={root}
      onMouseEnter={() => setO((c) => ({ ...c, hover: true }))}
      onMouseLeave={() => setO((c) => ({ ...c, hover: false }))}
      onFocus={() => setO((c) => ({ ...c, focus: true }))}
      onBlur={(e) => {
        if (root.current !== null && e.relatedTarget instanceof Node && root.current.contains(e.relatedTarget)) return;
        setO((c) => ({ ...c, focus: false, pinned: false }));
      }}
    >
      <UnstyledButton
        type="button"
        className="repo-chip-button round-btn"
        data-top="repo"
        aria-label={data.repo}
        aria-expanded={open}
        aria-controls={popId}
        onClick={() => setO((c) => (c.pinned ? CLOSED : { ...c, pinned: true }))}
      >
        <span className="repo-chip-name" aria-hidden="true">
          {repoInitials(data.repo)}
        </span>
        {!data.has_credential ? <span className="repo-chip-dot" role="img" aria-label="沒有憑證" /> : null}
      </UnstyledButton>
      {open ? (
        <div className="repo-popover" id={popId} role="group" aria-label="repo 資訊">
          <p className="repo-popover-repo">{data.repo}</p>
          <p className={!data.has_credential ? "no-credential" : "has-credential"} data-top="credential">
            {data.has_credential ? HAS_CREDENTIAL : NO_CREDENTIAL}
          </p>
          <div data-top="updated">{updated}</div>
        </div>
      ) : null}
    </span>
  );
}
