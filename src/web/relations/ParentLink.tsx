import { Text as MText } from "@mantine/core";
import type { ReactNode } from "react";

// 子任務的卡上標出父任務，一個連結。
export function ParentLink({ parent }: { parent: number | null }): ReactNode {
  if (parent === null) return null;
  return (
    <MText className="parent-link">
      父任務：<a href={`#task-${parent}`}>#{parent}</a>
    </MText>
  );
}
