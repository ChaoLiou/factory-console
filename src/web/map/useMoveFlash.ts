import { useEffect, useRef, useState } from "react";
import type { Task } from "../../shared/model.ts";
import type { BlockView } from "../../shared/waiting-on.ts";
import { takeMoves } from "./moves.ts";

// 閃的時間只有這一個來源：每次 0.6 秒、3 次。styles.css 的 .map-card.flash 要與它一致（樣式測試比對）。
export const FLASH_EACH_MS = 600;
export const FLASH_COUNT = 3;
export const FLASH_MS = FLASH_EACH_MS * FLASH_COUNT;

// 每次 tasks 變，比對換框，回傳正在閃的編號。比對的「上次位置」在 moves.ts 的模組變數裡，卸載不丟。
// kinds 是排隊任務的分類：看不看得到（排在前 cap 筆內）要與產線圖畫的順序一致。
export function useMoveFlash(tasks: Task[], kinds: ReadonlyMap<number, BlockView> = new Map()): ReadonlySet<number> {
  const [flashing, setFlashing] = useState<ReadonlySet<number>>(new Set());
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const moved = takeMoves(tasks, kinds);
    if (moved.length === 0) return;
    setFlashing((s) => new Set([...s, ...moved]));
    for (const n of moved) {
      const old = timers.current.get(n);
      if (old !== undefined) clearTimeout(old);
      timers.current.set(
        n,
        setTimeout(() => {
          timers.current.delete(n);
          setFlashing((s) => {
            const next = new Set(s);
            next.delete(n);
            return next;
          });
        }, FLASH_MS),
      );
    }
  }, [tasks]);

  useEffect(() => {
    const t = timers.current;
    return () => {
      for (const id of t.values()) clearTimeout(id);
      t.clear();
    };
  }, []);

  return flashing;
}
