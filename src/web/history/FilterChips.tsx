import { Button } from "@mantine/core";
import type { ReactNode } from "react";

// 篩選列裡三顆沒有資料的鈕：畫出來、佔位置，不動作（沒有點擊處理）。
// 要它們真的動，是另一筆任務。
const CHIPS = ["近 30 天", "只看重大", "有回頭的"] as const;

export function FilterChips(): ReactNode {
  return (
    <>
      {CHIPS.map((label) => (
        <Button key={label} type="button" variant="default" radius="xl" size="compact-md" className="history-chip">
          {label}
          <small>還沒有資料</small>
        </Button>
      ))}
    </>
  );
}
