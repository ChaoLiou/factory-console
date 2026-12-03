export type Route = { page: "home" } | { page: "specs" } | { page: "spec"; name: string };

// 路由放在 hash 裡。伺服器只有一個頁面，不需要新增伺服器路由。
export function parseRoute(hash: string): Route {
  const m = /^#\/specs(?:\/([^/]+))?\/?$/.exec(hash);
  if (!m) return { page: "home" };
  if (m[1] === undefined) return { page: "specs" };
  try {
    return { page: "spec", name: decodeURIComponent(m[1]) };
  } catch {
    return { page: "home" };
  }
}
