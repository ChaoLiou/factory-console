import type { OctokitLike } from "./github.ts";

type Response = { data: unknown; headers?: Record<string, unknown> };

// 請求層。只處理 GET：帶 ETag 的條件式請求，以及同一時間同一個請求只發一次。
// 只在記憶體。不看憑證，也不把 data 或 ETag 寫進日誌。
export function createConditionalOctokit(inner: OctokitLike): OctokitLike {
  const stored = new Map<string, { etag: string; response: Response }>();
  const inflight = new Map<string, Promise<Response>>();

  function keyOf(route: string, params: Record<string, unknown>): string {
    return JSON.stringify([route, sortDeep(params)]);
  }

  async function send(key: string, route: string, params: Record<string, unknown>): Promise<Response> {
    const prev = stored.get(key);
    const sendParams = prev
      ? {
          ...params,
          headers: { ...(params.headers as Record<string, unknown> | undefined), "if-none-match": prev.etag },
        }
      : params;
    try {
      const res = (await inner.request(route, sendParams)) as Response;
      const etag = res.headers?.etag;
      if (typeof etag === "string" && etag !== "") stored.set(key, { etag, response: res });
      return res;
    } catch (e) {
      if (prev && (e as { status?: number } | null)?.status === 304) return prev.response;
      throw e;
    }
  }

  return {
    request(route, params = {}) {
      if (!route.startsWith("GET ")) return inner.request(route, params);
      const key = keyOf(route, params);
      const pending = inflight.get(key);
      if (pending) return pending;
      const p = send(key, route, params).finally(() => {
        inflight.delete(key);
      });
      inflight.set(key, p);
      return p;
    },
  };
}

function sortDeep(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortDeep);
  if (v && typeof v === "object" && !ArrayBuffer.isView(v)) {
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, x]) => [k, sortDeep(x)]),
    );
  }
  return v;
}
