import type { Quota, QuotaResponse } from "../../shared/model.ts";

// 預覽情境開關：網址的 seed-quota 只放行 low、out，其餘丟掉。做法照 useLoad.ts 的 seed-fail。
export function quotaUrl(search: string): string {
  const v = new URLSearchParams(search).get("seed-quota");
  return v === "low" || v === "out" ? `/api/quota?seed-quota=${v}` : "/api/quota";
}

function isQuota(x: unknown): x is Quota {
  if (typeof x !== "object" || x === null) return false;
  const q = x as Record<string, unknown>;
  return (q.state === "low" || q.state === "out") && typeof q.remaining === "number" && typeof q.reset_at === "string";
}

// 讀不到、讀不懂一律回 null：額度提示是附加的，讀不到就當沒有，不能讓畫面多一個失敗。
export async function fetchQuota(
  opts: { fetch?: typeof fetch; search?: string; signal?: AbortSignal } = {},
): Promise<Quota | null> {
  const doFetch = opts.fetch ?? fetch;
  const search = opts.search ?? globalThis.location?.search ?? "";
  try {
    const res = await doFetch(quotaUrl(search), opts.signal ? { signal: opts.signal } : undefined);
    if (!res.ok) return null;
    const body = (await res.json()) as Partial<QuotaResponse> | null;
    return isQuota(body?.quota) ? body.quota : null;
  } catch {
    return null;
  }
}

// 恢復時間寫絕對時間 HH:MM（本機時區）。讀不懂的字串回空字串。
export function hhmm(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number): string => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}
