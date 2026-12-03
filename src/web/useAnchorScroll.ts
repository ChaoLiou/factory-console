import { useEffect } from "react";
import { ANCHORS } from "./Shell.tsx";
import type { Route } from "./route.ts";

// 從規格頁點側欄連結，hash 一換路由就跟著換頁，首頁的區塊是換頁之後才畫出來的。
// 瀏覽器原生的錨點捲動發生在畫出來之前，找不到目標。所以首頁畫好之後再捲一次。
// 連結本身不動，所以換頁照樣留在瀏覽紀錄裡，上一頁回得到原本的頁。
export function useAnchorScroll(route: Route): void {
  useEffect(() => {
    if (route.page !== "home") return;
    const id = window.location.hash.slice(1);
    if (!ANCHORS.some((a) => a.id === id)) return;
    document.getElementById(id)?.scrollIntoView();
  }, [route]);
}
