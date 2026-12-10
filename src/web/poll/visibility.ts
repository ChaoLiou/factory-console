import { useEffect, useState } from "react";

// document 沒有 visibilityState（沒有這個概念的環境）：當成看得見，也不監聽。
const hasVisibility = (): boolean => typeof document !== "undefined" && typeof document.visibilityState === "string";
const readVisible = (): boolean => !hasVisibility() || document.visibilityState !== "hidden";

// 分頁現在看不看得見。
export function usePageVisible(): boolean {
  const [visible, setVisible] = useState(readVisible);
  useEffect(() => {
    if (!hasVisibility()) return;
    const onChange = (): void => setVisible(readVisible());
    document.addEventListener("visibilitychange", onChange);
    onChange();
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);
  return visible;
}
