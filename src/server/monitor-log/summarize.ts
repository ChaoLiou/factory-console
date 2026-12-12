import { readTextCached } from "../local/fs-cache.ts";
import { checkLine, type MonitorLogLine } from "./record.ts";

export interface Summary {
  log: "present" | "missing";
  // 整份日誌略過的行數，不論在不在窗內。
  skipped: number;
  // 窗內（since ≤ t < until）的合格行。
  lines: MonitorLogLine[];
}

export interface Window {
  since: number;
  until: number;
}

// 檔案不存在算 missing；其他讀檔錯誤丟出，由命令決定怎麼回。
export function summarize(file: string, w: Window): Summary {
  let text: string;
  try {
    text = readTextCached(file);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return { log: "missing", skipped: 0, lines: [] };
    throw e;
  }
  let skipped = 0;
  const lines: MonitorLogLine[] = [];
  for (const raw of text.split("\n")) {
    if (raw === "") continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      skipped += 1;
      continue;
    }
    const line = checkLine(parsed);
    if (!line) {
      skipped += 1;
      continue;
    }
    const t = Date.parse(line.t);
    if (t >= w.since && t < w.until) lines.push(line);
  }
  return { log: "present", skipped, lines };
}

function bump(into: Record<string, number>, key: string): void {
  into[key] = (into[key] ?? 0) + 1;
}

export function errorsReport(s: Summary, w: Window) {
  const by_kind: Record<string, number> = {};
  const by_route: Record<string, number> = {};
  const by_status: Record<string, number> = {};
  let server_errors = 0;
  let exceptions = 0;
  for (const l of s.lines) {
    if (l.status >= 500 && l.status <= 599) {
      server_errors += 1;
      bump(by_route, l.path);
      bump(by_status, String(l.status));
    }
    if (l.kind !== "") {
      exceptions += 1;
      bump(by_kind, l.kind);
    }
  }
  return {
    source: "errors" as const,
    since: new Date(w.since).toISOString(),
    until: new Date(w.until).toISOString(),
    log: s.log,
    server_errors,
    exceptions,
    by_kind,
    by_route,
    by_status,
    skipped_lines: s.skipped,
  };
}

export function trafficReport(s: Summary, w: Window) {
  const by_route: Record<string, number> = {};
  for (const l of s.lines) bump(by_route, l.path);
  return {
    source: "traffic" as const,
    since: new Date(w.since).toISOString(),
    until: new Date(w.until).toISOString(),
    log: s.log,
    skipped_lines: s.skipped,
    by_route,
  };
}
