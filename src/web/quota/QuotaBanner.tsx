import { Alert } from "@mantine/core";
import type { ReactNode } from "react";
import type { Quota } from "../../shared/model.ts";
import { hhmm } from "./api.ts";

// 首頁頂端一條橫幅。null 什麼都不渲染，不佔位。
// 恢復時間是 GitHub 回的重置時間轉成絕對時間，不寫「還剩 N 分鐘」。
// readAt 是畫面上資料讀到的時間（首頁輪詢的 now）；沒有就不寫那一句。
export function QuotaBanner({ quota, readAt }: { quota: Quota | null; readAt?: string | null }): ReactNode {
  if (quota === null) return null;
  const reset = hhmm(quota.reset_at);
  if (quota.state === "low") {
    return (
      <Alert color="orange" variant="light" role="status" data-quota="low" title="額度不多">
        GitHub 額度剩 {quota.remaining} 次，{reset} 重置。派工與工人用同一個帳號。
      </Alert>
    );
  }
  const read = readAt ? hhmm(readAt) : "";
  return (
    <Alert color="red" variant="light" role="alert" data-quota="out" title="額度用完">
      GitHub 額度用完，{reset} 恢復。{read === "" ? "" : `畫面是 ${read} 讀到的，不是最新。`}
    </Alert>
  );
}
