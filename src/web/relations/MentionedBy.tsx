import { Text as MText } from "@mantine/core";
import type { ReactNode } from "react";

// 提到它的：被提到的那一筆列出提到它的任務編號，每個編號連到 #task-<編號>。
export function MentionedBy({ mentionedBy }: { mentionedBy: number[] }): ReactNode {
  if (mentionedBy.length === 0) return null;
  return (
    <MText className="mentioned-by">
      提到它的：
      {mentionedBy.map((n, i) => (
        <span key={n}>
          {i > 0 ? "　" : null}
          <a href={`#task-${n}`}>#{n}</a>
        </span>
      ))}
    </MText>
  );
}
