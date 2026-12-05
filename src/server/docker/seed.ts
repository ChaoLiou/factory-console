import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ContainerLog, ContainersResult, ContainerView } from "../../shared/model.ts";
import { maskSecrets } from "./mask.ts";

// 預覽用。source 為 seed 時讀 seed/containers.json，不呼叫 Docker。
// 檔案：以任務編號為鍵，值是 ContainersResult。沒有這筆任務的鍵就是沒有容器。

const UNREADABLE: ContainersResult = { status: "unreadable", reason: "初始資料讀不到" };

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function maskLog(log: unknown): ContainerLog | undefined {
  if (!isObj(log)) return undefined;
  if (log.status === "unreadable" && typeof log.reason === "string") {
    return { status: "unreadable", reason: maskSecrets(log.reason) };
  }
  if (log.status === "ok" && Array.isArray(log.lines)) {
    const lines = [];
    for (const l of log.lines) {
      if (!isObj(l) || typeof l.text !== "string" || (l.at !== null && typeof l.at !== "string")) return undefined;
      lines.push({ at: l.at as string | null, text: maskSecrets(l.text) });
    }
    return {
      status: "ok",
      lines,
      total: typeof log.total === "number" ? log.total : lines.length,
      total_exceeds: log.total_exceeds === true,
    };
  }
  return undefined;
}

function toView(raw: unknown, nowMs: number): ContainerView | undefined {
  if (!isObj(raw) || typeof raw.name !== "string") return undefined;
  if (raw.state !== "running" && raw.state !== "failed") return undefined;
  const log = maskLog(raw.log);
  if (!log) return undefined;
  const startedMs = typeof raw.started_at === "string" ? Date.parse(raw.started_at) : NaN;
  const started_at = Number.isNaN(startedMs) ? null : (raw.started_at as string);
  return {
    name: maskSecrets(raw.name),
    skill: typeof raw.skill === "string" ? raw.skill : null,
    station: (typeof raw.station === "string" ? raw.station : null) as ContainerView["station"],
    state: raw.state,
    started_at,
    elapsed_s: started_at === null ? null : Math.max(0, Math.floor((nowMs - startedMs) / 1000)),
    log,
  };
}

export function readSeedContainers(seedDir: string, task: number, now: () => Date = () => new Date()): ContainersResult {
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(join(seedDir, "containers.json"), "utf8"));
  } catch {
    return UNREADABLE;
  }
  if (!isObj(data)) return UNREADABLE;
  const entry = data[String(task)];
  if (entry === undefined) return { status: "ok", containers: [] };
  if (!isObj(entry)) return UNREADABLE;
  if (entry.status === "unreadable" && typeof entry.reason === "string") {
    return { status: "unreadable", reason: maskSecrets(entry.reason) };
  }
  if (entry.status !== "ok" || !Array.isArray(entry.containers)) return UNREADABLE;
  const nowMs = now().getTime();
  const containers: ContainerView[] = [];
  for (const c of entry.containers) {
    const v = toView(c, nowMs);
    if (!v) return UNREADABLE;
    containers.push(v);
  }
  return { status: "ok", containers };
}
