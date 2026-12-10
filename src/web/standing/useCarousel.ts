import { useCallback, useEffect, useRef, useState } from "react";

// 一張卡自己的輪播狀態（status-cards-kpi 6.2）。只活在 React state，不呼叫任何 API。
// 傳進來的是下段每一筆的編號：資料更新時陣列會是新的，索引要依目前那一筆的編號重新找。

export const CAROUSEL_MS = 4000;

export interface Carousel {
  index: number;
  pause: () => void;
  resume: () => void;
  next: () => void;
}

interface Pos {
  index: number;
  number: number | undefined;
}

function clamp(i: number, length: number): number {
  return Math.min(Math.max(i, 0), Math.max(length - 1, 0));
}

// 目前那一筆還在就跟著它走；不在了就夾回範圍。
function locate(numbers: readonly number[], pos: Pos): number {
  if (pos.number !== undefined) {
    if (numbers[pos.index] === pos.number) return pos.index;
    const found = numbers.indexOf(pos.number);
    if (found >= 0) return found;
  }
  return clamp(pos.index, numbers.length);
}

export function useCarousel(numbers: readonly number[], reduced: boolean): Carousel {
  const [pos, setPos] = useState<Pos>({ index: 0, number: numbers[0] });
  const [paused, setPaused] = useState(false);
  const index = locate(numbers, pos);
  const current = numbers[index];

  // 回呼要用最新的陣列與位置，但不能因為陣列換了就重設計時。
  const latest = useRef(numbers);
  latest.current = numbers;

  // 位置被夾回或跟著編號移動之後，把它記下來。
  useEffect(() => {
    setPos((p) => (p.index === index && p.number === current ? p : { index, number: current }));
  }, [index, current]);

  const step = useCallback(() => {
    const list = latest.current;
    if (list.length === 0) return;
    setPos((p) => {
      const to = (locate(list, p) + 1) % list.length;
      return { index: to, number: list[to] };
    });
  }, []);

  const running = numbers.length >= 2 && !reduced && !paused;
  useEffect(() => {
    if (!running) return;
    const id = setTimeout(step, CAROUSEL_MS);
    return () => clearTimeout(id);
  }, [running, current, step]);

  const pause = useCallback(() => setPaused(true), []);
  const resume = useCallback(() => setPaused(false), []);

  return { index, pause, resume, next: step };
}
