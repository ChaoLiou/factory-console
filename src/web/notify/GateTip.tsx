import { UnstyledButton } from "@mantine/core";
import { useState, type ReactNode } from "react";
import type { PendingGate } from "../../shared/gate-notify.ts";
import { desktopState, type DesktopState } from "./desktop.ts";

const MAX_SHOWN = 3;

// 頁內提示。一批新到的任務，最多列三筆。「知道了」與「允許桌面通知」只動這個畫面，不改任務。
export function GateTip(props: {
  batch: PendingGate[];
  permission?: DesktopState;
  onDismiss?: (batch: PendingGate[]) => void;
}): ReactNode {
  const [perm, setPerm] = useState<DesktopState>(props.permission ?? desktopState());
  // 記下被關掉的那一批；下一批新到是另一個陣列，會取代它。
  const [dismissed, setDismissed] = useState<PendingGate[] | null>(null);
  const { batch } = props;
  if (batch.length === 0 || dismissed === batch) return null;

  const more = batch.length - MAX_SHOWN;
  const allow = (): void => {
    void Notification.requestPermission().then(() => setPerm(desktopState()));
  };

  return (
    <div className="gate-tip" role="status">
      <div className="gate-tip-head">新的：</div>
      {batch.slice(0, MAX_SHOWN).map((g) => (
        <div className="gate-tip-row" key={g.key}>
          <a href={`#/task/${g.number}`}>#{g.number}</a> {g.title === "" ? "（沒有標題）" : g.title} · {g.gate}
        </div>
      ))}
      {more > 0 ? <div className="gate-tip-more">另外 {more} 筆</div> : null}
      {perm === "denied" ? (
        <div className="gate-tip-perm">瀏覽器已拒絕桌面通知。分頁標題與頁內提示仍然有效</div>
      ) : null}
      {perm === "granted" ? null : <div className="gate-tip-perm">只在頁內提示，沒有桌面通知</div>}
      <div className="gate-tip-actions">
        {perm === "default" ? (
          <UnstyledButton type="button" className="gate-tip-btn" onClick={allow}>
            允許桌面通知
          </UnstyledButton>
        ) : null}
        <UnstyledButton type="button" className="gate-tip-btn" onClick={() => {
            props.onDismiss?.(batch);
            setDismissed(batch);
          }}>
          知道了
        </UnstyledButton>
      </div>
    </div>
  );
}
