import type { ReportBody, ReportsResponse } from "../../../shared/model.ts";

// 預覽情境開關：網址的 seed-reports 只放行這些值，其餘丟掉。做法照 where/api.ts。
export const SEED_REPORTS_VALUES = ["overdue", "one", "empty", "fail", "fail-file", "extreme"] as const;

function seedSuffix(search: string, joiner: "?" | "&"): string {
  const raw = new URLSearchParams(search).get("seed-reports");
  if (raw === null) return "";
  const ok = raw.split(",").filter((v) => (SEED_REPORTS_VALUES as readonly string[]).includes(v));
  return ok.length === 0 ? "" : `${joiner}seed-reports=${ok.join(",")}`;
}

export function reportsUrl(search: string): string {
  return `/api/usage/reports${seedSuffix(search, "?")}`;
}

export function reportUrl(date: string, search: string): string {
  return `/api/usage/reports/${encodeURIComponent(date)}${seedSuffix(search, "?")}`;
}

interface FetchOpts {
  fetch?: typeof fetch;
  search?: string;
  signal?: AbortSignal;
}

function isReports(x: unknown): x is ReportsResponse {
  if (typeof x !== "object" || x === null) return false;
  const r = x as Record<string, unknown>;
  if (r.ok === false) return true;
  return r.ok === true && Array.isArray(r.dates) && typeof r.next === "object" && r.next !== null && "latest" in r && "metrics" in r;
}

function isBody(x: unknown): x is ReportBody {
  if (typeof x !== "object" || x === null) return false;
  const r = x as Record<string, unknown>;
  return typeof r.ok === "boolean" && typeof r.date === "string" && (r.content === null || typeof r.content === "string");
}

async function getJson(url: string, opts: FetchOpts): Promise<unknown> {
  const doFetch = opts.fetch ?? fetch;
  try {
    const res = await doFetch(url, opts.signal ? { signal: opts.signal } : undefined);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

// 讀不到、讀不懂一律回 null。呼叫的人決定保留上一次的結果。
export async function fetchReports(opts: FetchOpts = {}): Promise<ReportsResponse | null> {
  const search = opts.search ?? globalThis.location?.search ?? "";
  const body = await getJson(reportsUrl(search), opts);
  return isReports(body) ? body : null;
}

export async function fetchReport(date: string, opts: FetchOpts = {}): Promise<ReportBody | null> {
  const search = opts.search ?? globalThis.location?.search ?? "";
  const body = await getJson(reportUrl(date, search), opts);
  return isBody(body) ? body : null;
}

export interface ReportsFetcher {
  list: typeof fetchReports;
  one: typeof fetchReport;
}

export const defaultReportsFetcher: ReportsFetcher = { list: fetchReports, one: fetchReport };
