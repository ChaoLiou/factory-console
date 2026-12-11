import { useEffect, useRef, useState } from "react";
import type { SpecFeature, Task } from "../../shared/model.ts";
import type { SpecState } from "./Now.tsx";

class NotFound extends Error {}

// 任務在規格關卡才讀規格：先從列表找來源任務是這一筆的功能，再讀那一個功能的全文。
// stamp 是首頁輪詢最後一次成功的時間戳；它換了就重讀一次。null（還沒輪詢過）只讀打開那一次。
// 重讀不回 loading、失敗不蓋掉舊的、舊回應不蓋新的、內容相同不換物件。
// seedQuery 是預覽用的模擬參數，GitHub 模式是空字串。它不是 effect 的依賴：它跟 stamp 一起換。
export function useSpec(task: Task | undefined, stamp: string | null = null, seedQuery = ""): SpecState {
  const wanted = task?.place?.box === "規格關卡" ? task.number : null;
  const [state, setState] = useState<SpecState>({ phase: "idle" });
  const name = useRef<string | null>(null);
  const seq = useRef(0);
  const lastWanted = useRef<number | null>(null);
  const query = useRef(seedQuery);
  query.current = seedQuery;

  useEffect(() => {
    if (wanted === null) {
      lastWanted.current = null;
      name.current = null;
      setState({ phase: "idle" });
      return;
    }
    if (lastWanted.current !== wanted) {
      lastWanted.current = wanted;
      name.current = null;
      setState({ phase: "loading" });
    }
    let alive = true;
    const mine = ++seq.current;
    const suffix = query.current === "" ? "" : `?${query.current}`;

    const readOne = async (feature: string): Promise<SpecFeature> => {
      const res = await fetch(`/api/specs/${encodeURIComponent(feature)}${suffix}`);
      if (res.status === 404) throw new NotFound();
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as SpecFeature;
    };
    const readViaList = async (): Promise<SpecFeature> => {
      const list = await fetch(`/api/specs${suffix}`);
      if (!list.ok) throw new Error(`HTTP ${list.status}`);
      const specs = ((await list.json()) as { specs: { name: string; issue: number | null }[] }).specs;
      const hit = specs.find((s) => s.issue === wanted);
      if (!hit) throw new Error(`找不到 #${wanted} 的規格`);
      name.current = hit.name;
      return readOne(hit.name);
    };

    void (async () => {
      try {
        let feature: SpecFeature;
        if (name.current === null) {
          feature = await readViaList();
        } else {
          try {
            feature = await readOne(name.current);
          } catch (e) {
            if (!(e instanceof NotFound)) throw e;
            name.current = null;
            feature = await readViaList();
          }
        }
        if (!alive || mine !== seq.current) return;
        setState((prev) =>
          prev.phase === "loaded" && JSON.stringify(prev.feature) === JSON.stringify(feature) ? prev : { phase: "loaded", feature },
        );
      } catch (e) {
        if (!alive || mine !== seq.current) return;
        const reason = e instanceof NotFound ? `找不到 #${wanted} 的規格` : e instanceof Error ? e.message : String(e);
        setState((prev) => (prev.phase === "loaded" ? prev : { phase: "failed", reason }));
      }
    })();
    return () => {
      alive = false;
    };
  }, [wanted, stamp]);
  return state;
}
