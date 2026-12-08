// task 的 number 是 null：編號不是正整數。raw 是網址裡原本的字，畫面寫「找不到 #<raw>」。
export type Route =
  | { page: "home" }
  | { page: "specs" }
  | { page: "spec"; name: string }
  | { page: "task"; number: number | null; raw: string }
  | { page: "decide"; number: number | null; raw: string }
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

function taskNumber(raw: string): number | null {
  return /^[1-9]\d{0,8}$/.test(raw) ? Number(raw) : null;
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
    const raw = decoded(t[1] as string) ?? (t[1] as string);
    return { page: "task", number: taskNumber(raw), raw };
  }
  // #/decide 沒有編號走同一條，raw 是空字串。
  const d = /^#\/decide(?:\/([^/]*))?\/?$/.exec(hash);
  if (d) {
    const rawPart = d[1] ?? "";
    const raw = decoded(rawPart) ?? rawPart;
    return { page: "decide", number: taskNumber(raw), raw };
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
