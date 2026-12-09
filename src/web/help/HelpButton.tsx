import { ActionIcon } from "@mantine/core";
import type { ReactNode } from "react";
import { Icon } from "../icons/Icon.tsx";
import { Help } from "../icons/index.ts";
import { useHelp } from "./HelpProvider.tsx";

// 標題旁的問號。只帶區塊識別名稱（CONTEXT.md「區塊說明」的 #### 標題），不帶說明文字。
// block 必須是字面字串：coverage.test.ts 靠掃字面值比對 CONTEXT.md。
export function HelpButton({ block }: { block: string }): ReactNode {
  const { open } = useHelp();
  return (
    <ActionIcon
      type="button"
      variant="subtle"
      size="sm"
      radius="xl"
      className="help-button"
      aria-label={`說明：${block}`}
      onClick={(e) => open(block, e.currentTarget)}
    >
      <Icon of={Help} size={16} />
    </ActionIcon>
  );
}
