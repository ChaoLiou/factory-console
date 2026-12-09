import { useEffect, useMemo, useState } from "react";
import type { ContainersResult, Task } from "../../shared/model.ts";
import { fetchContainers } from "../api.ts";

// 對每一筆「進行中」的任務問一次容器，回 編號 → 最早的 running 容器的開始時間。
// 沒有容器、讀不到、還沒回來都放 null。不自己開計時器：只在 now 變（poll 帶來新的）才重讀。

function earliestRunning(r: ContainersResult): string | null {
  if (r.status !== "ok") return null;
  let best: string | null = null;
  let bestAt = Number.POSITIVE_INFINITY;
  for (const c of r.containers) {
    if (c.state !== "running" || c.started_at === null) continue;
    const at = Date.parse(c.started_at);
    if (Number.isNaN(at)) continue;
    if (at < bestAt) {
      bestAt = at;
      best = c.started_at;
    }
  }
  return best;
}

export function useRunningContainers(tasks: Task[], now: string): Map<number, string | null> {
  const numbers = useMemo(
    () =>
      tasks
        .filter((t) => t.state === "open" && t.place?.state === "running")
        .map((t) => t.number)
        .sort((a, b) => a - b),
    [tasks],
  );
  const key = numbers.join(",");
  const [held, setHeld] = useState<Map<number, string | null>>(new Map());

  useEffect(() => {
    let alive = true;
    const list = key === "" ? [] : key.split(",").map(Number);
    // 離開進行中的丟掉；cleanup 之後晚到的回應不採用。
    setHeld((prev) => new Map([...prev].filter(([n]) => list.includes(n))));
    for (const n of list) {
      fetchContainers(n).then(
        (r) => {
          if (alive) setHeld((prev) => new Map(prev).set(n, earliestRunning(r)));
        },
        () => {
          if (alive) setHeld((prev) => new Map(prev).set(n, null));
        },
      );
    }
    return () => {
      alive = false;
    };
  }, [key, now]);

  return useMemo(() => new Map(numbers.map((n) => [n, held.get(n) ?? null])), [numbers, held]);
}
