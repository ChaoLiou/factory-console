import { Text as MText } from "@mantine/core";
import type { ReactNode } from "react";
import type { RelatedCard as Card, RelatedKind } from "../../shared/related.ts";
import { historyOf } from "../../shared/related.ts";
import { Child, Parent, type IconComponent } from "../icons/index.ts";
import { Icon } from "../icons/Icon.tsx";
import { formatTime } from "../time.ts";

const KIND_TEXT: Record<RelatedKind, { icon: IconComponent | string; text: string }> = {
  parent: { icon: Parent, text: "父任務" },
  child: { icon: Child, text: "子任務" },
  blocked_by: { icon: "⛔", text: "擋住這筆" },
  blocks: { icon: "⏸", text: "被這筆擋住" },
  mentioned_by: { icon: "@", text: "提到這筆" },
};

// 父、子換成圖示；其餘仍是文字符號（第 4 塊處理）。
function KindIcon({ of }: { of: IconComponent | string }): ReactNode {
  return typeof of === "string" ? <span aria-hidden="true">{of}</span> : <Icon of={of} size={14} />;
}

function placeText(card: Card): string {
  if (card.task === null) return "讀不到";
  if (card.task.state === "closed") return "已關掉";
  return card.task.place?.box ?? "讀不到";
}

// 一張卡。原生 <details>：預設收起，不產生 button。內文與歷史一律文字節點。
export function RelatedCard({ card, repo }: { card: Card; repo: string }): ReactNode {
  const task = card.task;
  return (
    <details className="related-card" data-number={card.number}>
      <summary className="related-card-summary">
        <span className="related-kinds">
          {card.kinds.map((k) => (
            <span key={k} className="related-kind">
              <KindIcon of={KIND_TEXT[k].icon} /> {KIND_TEXT[k].text}
            </span>
          ))}
        </span>
        <span className="related-number">#{card.number}</span>
        <span className="related-title">{task === null ? "" : task.title}</span>
        <span className="related-place">{placeText(card)}</span>
      </summary>
      <div className="related-card-body">
        {task === null ? (
          <>
            <MText size="sm">內容與歷史讀不到</MText>
            <a href={`https://github.com/${repo}/issues/${card.number}`} target="_blank" rel="noopener noreferrer">
              在 GitHub 開 #{card.number}
            </a>
          </>
        ) : (
          <>
            <div className="related-scroll related-body-text">{task.body === "" ? "沒有內文" : task.body}</div>
            <History task={task} />
            <a href={`#/task/${card.number}`}>開任務詳細</a>
          </>
        )}
      </div>
    </details>
  );
}

function History({ task }: { task: NonNullable<Card["task"]> }): ReactNode {
  const events = historyOf(task);
  return (
    <div className="related-scroll related-history">
      {events.length === 0
        ? "還沒有標籤事件"
        : events.map((e, i) => (
            <div key={i} className="related-history-row">
              {formatTime(e.at)}　{e.action === "labeled" ? "貼上" : "撕掉"}　{e.label}　{e.actor}
            </div>
          ))}
    </div>
  );
}
