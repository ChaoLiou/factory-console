// 關卡決定頁「容器有狀況」的判斷。純函式：不讀時鐘、不碰網路、不存。
import type { ContainersState } from "../web/detail/useContainers.ts";
import type { Task } from "./model.ts";

export type GateAlert =
  | { kind: "container-failed"; names: string[] }
  | { kind: "docker-unreadable"; reason: string }
  | { kind: "round-failed"; round: number; skill: string };

// 只看 current 的那一站。沒有那一站、沒有輪、最後一輪不是失敗，都不成立。
function roundFailed(task: Task): GateAlert | null {
  const st = task.line.stations.find((s) => s.current);
  const rounds = st?.trace?.rounds;
  if (!st || !rounds || rounds.length === 0) return null;
  if (rounds[rounds.length - 1].result !== "failure") return null;
  return { kind: "round-failed", round: rounds.length, skill: st.skill };
}

// 順序固定：容器失敗、讀不到、第 N 輪失敗。
export function gateAlerts(task: Task, state: ContainersState): GateAlert[] {
  const out: GateAlert[] = [];
  if (state.phase === "loaded") {
    const { result, stale } = state;
    if (stale !== null) {
      // stale 不是 null：最近一次讀失敗，手上是舊結果。舊的不當成新的，也不當成沒有狀況。
      out.push({ kind: "docker-unreadable", reason: stale });
    } else if (result.status === "ok") {
      const names = result.containers.filter((c) => c.state === "failed").map((c) => c.name);
      if (names.length > 0) out.push({ kind: "container-failed", names });
    } else {
      out.push({ kind: "docker-unreadable", reason: result.reason });
    }
  }
  const r = roundFailed(task);
  if (r) out.push(r);
  return out;
}
