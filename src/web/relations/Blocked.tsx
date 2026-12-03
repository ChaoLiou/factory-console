import { Text as MText } from "@mantine/core";
import type { ReactNode } from "react";
import type { Task } from "../../shared/model.ts";
import { openBlockers, WAITING } from "./graph.ts";

// 在等：擋住者裡在清單而且還開著的，才標，並只列那幾筆。全部已關掉就不畫。
export function Blocked({ blockedBy, tasks }: { blockedBy: number[]; tasks: Task[] }): ReactNode {
  const open = openBlockers(blockedBy, tasks);
  if (open.length === 0) return null;
  return (
    <MText className="blocked">
      {WAITING}：
      {open.map((n, i) => (
        <span key={n}>
          {i > 0 ? "　" : null}
          <a href={`#task-${n}`}>#{n}</a>
        </span>
      ))}
    </MText>
  );
}
