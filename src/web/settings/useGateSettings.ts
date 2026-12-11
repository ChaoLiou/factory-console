import { useEffect, useState } from "react";
import type { GateSettings } from "../../shared/model.ts";
import { fetchSettings } from "./SettingsContent.tsx";

// 讀一次設定給任務頁、新任務視窗、決定頁用。讀不到就是 null，由各元件當成「不給改」。
// enabled 是 false 時不讀（呼叫端已經自己帶了設定）。
export function useGateSettings(enabled = true): GateSettings | null {
  const [settings, setSettings] = useState<GateSettings | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    fetchSettings().then(
      (s) => {
        if (alive) setSettings(s);
      },
      () => {
        if (alive) setSettings(null);
      },
    );
    return () => {
      alive = false;
    };
  }, [enabled]);
  return settings;
}
