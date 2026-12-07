import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import type { NetworkInterfaceInfo } from "node:os";
import type { Hono } from "hono";

export const SESSION_COOKIE = "console_session";
export const SESSION_MAX_AGE = 2592000; // 30 天
export const MAX_FAILURES = 5;

// 私有網段：192.168.0.0/16、10.0.0.0/8、172.16.0.0/12。
export function isPrivateIPv4(addr: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(addr);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  if (m.slice(1).some((p) => Number(p) > 255)) return false;
  return a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}

// 對端位址可以是 IPv4-mapped IPv6（::ffff:a.b.c.d）。其他一律不認。
export function peerAllowed(peer: string | undefined): boolean {
  if (!peer) return false;
  const v4 = peer.startsWith("::ffff:") ? peer.slice(7) : peer;
  return v4 === "127.0.0.1" || isPrivateIPv4(v4);
}

export function isLoopbackPeer(peer: string | undefined): boolean {
  if (!peer) return false;
  return (peer.startsWith("::ffff:") ? peer.slice(7) : peer) === "127.0.0.1";
}

// 第一個私有網段的 IPv4。挑不到就丟錯，不退回 0.0.0.0。
export function pickLanAddress(
  interfaces: Record<string, NetworkInterfaceInfo[] | undefined>,
): string {
  for (const list of Object.values(interfaces)) {
    for (const info of list ?? []) {
      if (info.family === "IPv4" && !info.internal && isPrivateIPv4(info.address)) return info.address;
    }
  }
  throw new Error("區網模式要開，但這台機器沒有私有網段（192.168.x.x、10.x.x.x、172.16–31.x.x）的 IPv4 位址");
}

export interface Pairing {
  currentCode(): string | undefined;
  // 對的話回 session 值；錯的回 undefined。
  tryCode(input: unknown): string | undefined;
  hasSession(value: string | undefined): boolean;
  // 測試與 tryCode 用：直接發一個 session。
  issueSession(): string;
}

function digest(s: string): Buffer {
  return createHash("sha256").update(s).digest();
}

export function createPairing(opts: { print: (line: string) => void }): Pairing {
  let code: string | undefined;
  let failures = 0;
  const sessions = new Set<string>();

  const fresh = (): void => {
    code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    failures = 0;
    opts.print(`配對碼：${code}`);
  };
  fresh();

  const issueSession = (): string => {
    const v = randomBytes(32).toString("hex");
    sessions.add(v);
    return v;
  };

  return {
    currentCode: () => code,
    issueSession,
    hasSession: (v) => v !== undefined && sessions.has(v),
    tryCode(input) {
      // 兩邊先雜湊成等長再比，長度不同也不會提前結束。
      const given = digest(typeof input === "string" ? input : "");
      const expected = digest(code ?? "");
      const match = typeof input === "string" && code !== undefined && timingSafeEqual(given, expected);
      if (match) {
        code = undefined;
        failures = 0;
        return issueSession();
      }
      failures += 1;
      if (failures >= MAX_FAILURES) fresh();
      return undefined;
    },
  };
}

export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return undefined;
}

const PAIR_PAGE = `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>配對</title></head>
<body>
<h1>配對</h1>
<p>輸入筆電畫面上的 6 位數字。</p>
<form id="f"><input id="code" inputmode="numeric" autocomplete="off" maxlength="6" required>
<button type="submit">配對</button></form>
<p id="msg" role="status"></p>
<script src="/pair?script=1"></script>
</body></html>`;

// CSP 不准內嵌 script，所以腳本從同一條 /pair 路徑取。
const PAIR_SCRIPT = `document.getElementById("f").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = document.getElementById("msg");
  const res = await fetch("/pair", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: document.getElementById("code").value }),
  });
  if (res.ok) { location.href = "/"; return; }
  msg.textContent = res.status === 401 ? "配對碼不對" : "被擋下了（" + res.status + "）";
});
`;

export function registerPairRoutes(app: Hono, pairing: Pairing): void {
  app.get("/pair", (c) => {
    if (c.req.query("script")) {
      return c.body(PAIR_SCRIPT, 200, { "Content-Type": "text/javascript; charset=utf-8" });
    }
    return c.html(PAIR_PAGE);
  });
  // Origin 與內容型別已經在 guard 擋過。
  app.post("/pair", async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      body = undefined;
    }
    const code = typeof body === "object" && body !== null ? (body as { code?: unknown }).code : undefined;
    const session = pairing.tryCode(code);
    if (!session) return c.json({ ok: false, error: "配對碼不對" }, 401);
    c.header(
      "Set-Cookie",
      `${SESSION_COOKIE}=${session}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MAX_AGE}`,
    );
    return c.json({ ok: true });
  });
}
