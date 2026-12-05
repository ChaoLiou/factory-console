import { useEffect, useState } from "react";
import type { GlossaryEntry, GlossaryResponse } from "../../shared/model.ts";

export type GlossaryState =
  | { phase: "idle" }
  | { phase: "loading" }
  | { phase: "ok"; entries: GlossaryEntry[]; missing: string[] }
  | { phase: "unreadable"; reason: string };

// 詳細頁載入時讀一次。點 i 只查這一次的結果，不再打請求。
export function useGlossary(): GlossaryState {
  const [state, setState] = useState<GlossaryState>({ phase: "loading" });
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const res = await fetch("/api/glossary");
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = (await res.json()) as GlossaryResponse;
        if (!alive) return;
        setState(
          body.status === "ok"
            ? { phase: "ok", entries: body.entries, missing: body.missing }
            : { phase: "unreadable", reason: body.reason },
        );
      } catch (e) {
        if (alive) setState({ phase: "unreadable", reason: e instanceof Error ? e.message : String(e) });
      }
    })();
    return () => {
      alive = false;
    };
  }, []);
  return state;
}
