// task 的 number 是 null：編號不是正整數。raw 是網址裡原本的字，畫面寫「找不到 #<raw>」。
export type Route =
  | { page: "home" }
  | { page: "specs" }
  | { page: "spec"; name: string }
  | { page: "task"; number: number | null; raw: string };

// 路由放在 hash 裡。伺服器只有一個頁面，不需要新增伺服器路由。
export function parseRoute(hash: string): Route {
  const t = /^#\/task\/([^/]*)\/?$/.exec(hash);
  if (t) {
    let raw = t[1] as string;
    try {
      raw = decodeURIComponent(raw);
    } catch {
      // 讀不懂的百分比編碼，照原字顯示。
    }
    return { page: "task", number: /^[1-9]\d{0,8}$/.test(raw) ? Number(raw) : null, raw };
  }
  const m = /^#\/specs(?:\/([^/]+))?\/?$/.exec(hash);
  if (!m) return { page: "home" };
  if (m[1] === undefined) return { page: "specs" };
  try {
    return { page: "spec", name: decodeURIComponent(m[1]) };
  } catch {
    return { page: "home" };
  }
}
