import type { UsageResponse } from "../../shared/model.ts";

// 預覽情境開關：網址的 seed-usage 只放行這些值，其餘丟掉。做法照 quota/api.ts。
export const SEED_USAGE_VALUES = [
  "cooldown",
  "no-workers",
  "many-workers",
  "quota-low",
  "quota-out",
  "fail-workers",
  "fail-cooldown",
  "fail-quota",
  "fail-claude",
  "graphql-stale",
  "graphql-no-file",
  "graphql-unreadable",
  "machine-warn",
  "machine-full",
  "machine-warming",
  "fail-machine",
] as const;

export function usageUrl(search: string): string {
  const raw = new URLSearchParams(search).get("seed-usage");
  if (raw === null) return "/api/usage";
  const ok = raw
    .split(",")
    .filter((v) => (SEED_USAGE_VALUES as readonly string[]).includes(v));
  return ok.length === 0 ? "/api/usage" : `/api/usage?seed-usage=${ok.join(",")}`;
}

function isUsage(x: unknown): x is UsageResponse {
  if (typeof x !== "object" || x === null) return false;
  const u = x as Record<string, unknown>;
  return ["cooldown", "workers", "quota", "claude"].every((k) => typeof u[k] === "object" && u[k] !== null);
}

// 讀不到、讀不懂一律回 null。呼叫的人決定保留上一次的結果。
export async function fetchUsage(
  opts: { fetch?: typeof fetch; search?: string; signal?: AbortSignal } = {},
): Promise<UsageResponse | null> {
  const doFetch = opts.fetch ?? fetch;
  const search = opts.search ?? globalThis.location?.search ?? "";
  try {
    const res = await doFetch(usageUrl(search), opts.signal ? { signal: opts.signal } : undefined);
    if (!res.ok) return null;
    const body: unknown = await res.json();
    return isUsage(body) ? body : null;
  } catch {
    return null;
  }
}
