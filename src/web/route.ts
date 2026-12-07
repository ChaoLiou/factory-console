// task 的 number 是 null：編號不是正整數。raw 是網址裡原本的字，畫面寫「找不到 #<raw>」。
export type Route =
  | { page: "home" }
  | { page: "specs" }
  | { page: "spec"; name: string }
  | { page: "task"; number: number | null; raw: string }
  | { page: "done" }
  | { page: "m-home" }
  | { page: "m-spec"; name: string }
  | { page: "m-answer"; number: number | null; raw: string };

function decoded(s: string): string | null {
  try {
    return decodeURIComponent(s);
  } catch {
    return null;
  }
}

// 手機的三條路由。壞的百分比編碼回手機首頁；壞的編號帶 null 與原字，同 task。
function parseMobile(hash: string): Route | null {
  if (/^#\/m\/?$/.test(hash)) return { page: "m-home" };
  const s = /^#\/m\/spec\/([^/]+)\/?$/.exec(hash);
  if (s) {
    const name = decoded(s[1] as string);
    return name === null ? { page: "m-home" } : { page: "m-spec", name };
  }
  const a = /^#\/m\/answer\/([^/]*)\/?$/.exec(hash);
  if (a) {
    const raw = decoded(a[1] as string) ?? (a[1] as string);
    return { page: "m-answer", number: /^[1-9]\d{0,8}$/.test(raw) ? Number(raw) : null, raw };
  }
  if (/^#\/m\//.test(hash)) return { page: "m-home" };
  return null;
}

// 路由放在 hash 裡。伺服器只有一個頁面，不需要新增伺服器路由。
export function parseRoute(hash: string): Route {
  const mobile = parseMobile(hash);
  if (mobile) return mobile;
  if (/^#\/done\/?$/.test(hash)) return { page: "done" };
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
