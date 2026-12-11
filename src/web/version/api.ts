import type { VersionInfo } from "../../shared/model.ts";

// 預覽情境開關：網址的 seed-version 只放行這兩個值，其餘丟掉。做法照 usage/api.ts。
export const SEED_VERSION_VALUES = ["none", "newer"] as const;

export function versionUrl(search: string): string {
  const raw = new URLSearchParams(search).get("seed-version");
  if (raw !== null && (SEED_VERSION_VALUES as readonly string[]).includes(raw)) {
    return `/api/version?seed-version=${raw}`;
  }
  return "/api/version";
}

function isVersion(x: unknown): x is VersionInfo {
  if (typeof x !== "object" || x === null) return false;
  const v = x as Record<string, unknown>;
  if (v["commit"] === null) return true;
  return typeof v["commit"] === "string" && typeof v["merged_at"] === "string" && typeof v["url"] === "string";
}

// 讀不到、讀不懂一律回 null。呼叫的人決定保留上一次的結果。
export async function fetchVersion(
  opts: { fetch?: typeof fetch; search?: string; signal?: AbortSignal } = {},
): Promise<VersionInfo | null> {
  const doFetch = opts.fetch ?? fetch;
  const search = opts.search ?? globalThis.location?.search ?? "";
  try {
    const res = await doFetch(versionUrl(search), opts.signal ? { signal: opts.signal } : undefined);
    if (!res.ok) return null;
    const body: unknown = await res.json();
    return isVersion(body) ? body : null;
  } catch {
    return null;
  }
}
