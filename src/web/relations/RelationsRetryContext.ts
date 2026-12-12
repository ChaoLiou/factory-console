import { createContext, useContext } from "react";

// 提示列要的三樣：關聯讀失敗而有憑證、重讀進行中、重讀的入口。
export interface RelationsRetry {
  failed: boolean;
  retrying: boolean;
  retry: () => void;
}

// 沒有 provider（測試單獨畫一頁）是 null，RetryBar 不畫。
export const RelationsRetryContext = createContext<RelationsRetry | null>(null);

export function useRelationsRetry(): RelationsRetry | null {
  return useContext(RelationsRetryContext);
}
