import { createContext, useContext, type ReactNode } from "react";
import type { UsageState } from "./useUsage.ts";

export interface UsageMenuValue {
  state: UsageState;
  // 選單開關回報給 App.tsx：用量只在開著時讀。
  onOpenChange: (open: boolean) => void;
}

const EMPTY: UsageMenuValue = { state: { usage: null, stale: false }, onOpenChange: () => {} };
const Ctx = createContext<UsageMenuValue>(EMPTY);

// App.tsx 持有用量讀取，頂端的選單經這裡拿。和 VersionProvider 同一個理由：Shell 有十處呼叫。
export function UsageMenuProvider({ value, children }: { value: UsageMenuValue; children: ReactNode }): ReactNode {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useUsageMenuContext(): UsageMenuValue {
  return useContext(Ctx);
}
