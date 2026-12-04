import { useEffect, useState } from "react";
import type { SpecFeature, Task } from "../../shared/model.ts";
import type { SpecState } from "./Now.tsx";

// 任務在規格關卡才讀規格：先從列表找來源任務是這一筆的功能，再讀那一個功能的全文。
export function useSpec(task: Task | undefined): SpecState {
  const wanted = task?.place?.box === "規格關卡" ? task.number : null;
  const [state, setState] = useState<SpecState>({ phase: "idle" });
  useEffect(() => {
    if (wanted === null) {
      setState({ phase: "idle" });
      return;
    }
    let alive = true;
    setState({ phase: "loading" });
    void (async () => {
      try {
        const list = await fetch("/api/specs");
        if (!list.ok) throw new Error(`HTTP ${list.status}`);
        const specs = ((await list.json()) as { specs: { name: string; issue: number | null }[] }).specs;
        const hit = specs.find((s) => s.issue === wanted);
        if (!hit) throw new Error(`找不到 #${wanted} 的規格`);
        const res = await fetch(`/api/specs/${encodeURIComponent(hit.name)}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const feature = (await res.json()) as SpecFeature;
        if (alive) setState({ phase: "loaded", feature });
      } catch (e) {
        if (alive) setState({ phase: "failed", reason: e instanceof Error ? e.message : String(e) });
      }
    })();
    return () => {
      alive = false;
    };
  }, [wanted]);
  return state;
}
