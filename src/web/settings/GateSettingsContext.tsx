import { createContext, useContext, type ReactNode } from "react";
import type { GateSettings } from "../../shared/model.ts";
import { useGateSettings } from "./useGateSettings.ts";

// 任務頁、新任務視窗、決定頁共用同一份設定，App 讀一次。
// 沒有 Provider 或還沒讀到就是 null：各元件當成「不給改」，不發請求。
export const GateSettingsContext = createContext<GateSettings | null>(null);

export function GateSettingsProvider({ children }: { children: ReactNode }): ReactNode {
  const settings = useGateSettings();
  return <GateSettingsContext.Provider value={settings}>{children}</GateSettingsContext.Provider>;
}

export const useGateSettingsContext = (): GateSettings | null => useContext(GateSettingsContext);
