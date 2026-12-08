import { describe, expect, it } from "vitest";
import { Hono } from "hono";
import { createApp } from "./app.ts";
import { guard } from "./guard.ts";
import { createPairing, pickLanAddress, registerPairRoutes } from "./pairing.ts";

const PORT = 4870;
const LAN = "192.168.1.20";

function setup() {
  const printed: string[] = [];
  const pairing = createPairing({ print: (s) => printed.push(s) });
  const app = new Hono();
  app.use("*", guard(PORT, { address: LAN, pairing }));
  app.get("/api/console", (c) => c.json({ ok: true }));
  registerPairRoutes(app, pairing);
  return { app, pairing, printed };
}

function req(app: Hono, peer: string | undefined, path: string, init: RequestInit & { host?: string } = {}) {
  const { host, ...rest } = init;
  const headers = { Host: host ?? `${LAN}:${PORT}`, ...(rest.headers as Record<string, string> | undefined) };
  const env = peer === undefined ? {} : { incoming: { socket: { remoteAddress: peer } } };
  return app.request(path, { ...rest, headers }, env);
}

function post(app: Hono, peer: string, code: string, origin: string | null = `http://${LAN}:${PORT}`) {
  return req(app, peer, "/pair", {
    method: "POST",
    body: JSON.stringify({ code }),
    headers: { "Content-Type": "application/json", ...(origin ? { Origin: origin } : {}) },
  });
}

describe("pickLanAddress", () => {
  const ifs = (addrs: string[]) => ({
    eth0: addrs.map((address) => ({ address, family: "IPv4", internal: false })),
  });
  it("挑第一個私有網段的 IPv4", () => {
    expect(pickLanAddress(ifs(["8.8.8.8", "172.20.0.5", "10.0.0.2"]) as never)).toBe("172.20.0.5");
  });
  it("挑不到時丟錯並說原因", () => {
    expect(() => pickLanAddress(ifs(["8.8.8.8", "172.32.0.1"]) as never)).toThrow(/私有網段/);
  });
});

describe("區網模式來源位址", () => {
  it.each([
    ["172.15.0.1", 403],
    ["172.16.0.1", 200],
    ["172.31.255.1", 200],
    ["172.32.0.1", 403],
    ["8.8.8.8", 403],
    ["192.168.3.4", 200],
    ["10.1.2.3", 200],
    ["127.0.0.1", 200],
    ["::ffff:192.168.3.4", 200],
  ])("對端 %s → %i（有 cookie 或本機）", async (peer, status) => {
    const { app, pairing } = setup();
    const cookie = pairing.issueSession();
    const res = await req(app, peer, "/api/console", { headers: { Cookie: `console_session=${cookie}` } });
    expect(res.status).toBe(status);
  });

  it("讀不到對端位址當不在", async () => {
    const { app } = setup();
    expect((await req(app, undefined, "/api/console")).status).toBe(403);
  });

  it("Host 加入區網位址；不在集合的 Host 仍 403", async () => {
    const { app } = setup();
    expect((await req(app, "127.0.0.1", "/api/console", { host: `${LAN}:${PORT}` })).status).toBe(200);
    expect((await req(app, "127.0.0.1", "/api/console", { host: "evil.example" })).status).toBe(403);
  });
});

describe("不要配對", () => {
  function setupNoPairing() {
    const app = new Hono();
    app.use("*", guard(PORT, { address: LAN }));
    app.get("/api/console", (c) => c.json({ ok: true }));
    app.get("/pair", (c) => c.text("一般路由", 404));
    return app;
  }
  const json = (origin?: string) => ({
    method: "POST",
    body: "{}",
    headers: { "Content-Type": "application/json", ...(origin ? { Origin: origin } : {}) },
  });

  it("不帶 cookie 的私有網段請求得 200", async () => {
    const app = setupNoPairing();
    expect((await req(app, "192.168.1.30", "/api/console")).status).toBe(200);
  });
  it("帶舊 cookie 也照常放行", async () => {
    const app = setupNoPairing();
    const res = await req(app, "192.168.1.30", "/api/console", { headers: { Cookie: "console_session=stale" } });
    expect(res.status).toBe(200);
  });
  it("公網對端 403", async () => {
    expect((await req(setupNoPairing(), "8.8.8.8", "/api/console")).status).toBe(403);
  });
  it("別的 Host 403", async () => {
    expect((await req(setupNoPairing(), "192.168.1.30", "/api/console", { host: "evil.example" })).status).toBe(403);
  });
  it("POST 別的 Origin 403，沒帶 Origin 也 403", async () => {
    const app = setupNoPairing();
    expect((await req(app, "192.168.1.30", "/api/console", json("http://evil.example"))).status).toBe(403);
    expect((await req(app, "192.168.1.30", "/api/console", json())).status).toBe(403);
  });
  it("要配對時同樣的請求仍然 403（對照）", async () => {
    const { app } = setup();
    expect((await req(app, "192.168.1.30", "/api/console")).status).toBe(403);
  });
});

describe("不要配對時的 /pair（createApp）", () => {
  const app = createApp({
    port: PORT, repo: "a/b", source: "seed", hasCredential: () => false, webRoot: "/x",
    lan: { address: LAN },
  });
  const ok = `http://${LAN}:${PORT}`;

  it("GET /pair 沒有配對流程", async () => {
    const res = await req(app as never, "192.168.1.30", "/pair");
    expect(res.status).toBe(404);
  });
  it("POST /pair 帶任何碼都沒有 Set-Cookie", async () => {
    for (const code of ["000000", "123456", ""]) {
      const res = await post(app as never, "192.168.1.30", code, ok);
      expect(res.headers.get("Set-Cookie")).toBeNull();
      expect(res.status).not.toBe(200);
    }
  });
});

describe("關著時", () => {
  it("區網位址的 Host 仍是 403", async () => {
    const app = new Hono();
    app.use("*", guard(PORT));
    app.get("/api/console", (c) => c.text("ok"));
    const res = await app.request("/api/console", { headers: { Host: `${LAN}:${PORT}` } });
    expect(res.status).toBe(403);
  });
});

describe("配對", () => {
  it("沒有 cookie：非本機除 /pair 外一律 403；本機不需要", async () => {
    const { app } = setup();
    expect((await req(app, "192.168.1.30", "/api/console")).status).toBe(403);
    expect((await req(app, "192.168.1.30", "/pair")).status).toBe(200);
    expect((await req(app, "127.0.0.1", "/api/console")).status).toBe(200);
  });

  it("配對碼是 6 位數字，啟動畫面印出", () => {
    const { pairing, printed } = setup();
    expect(pairing.currentCode()).toMatch(/^\d{6}$/);
    expect(printed.join("\n")).toContain(pairing.currentCode()!);
  });

  it("對：設 HttpOnly SameSite=Strict cookie，之後帶 cookie 通過，且內文不含 session", async () => {
    const { app, pairing } = setup();
    const res = await post(app, "192.168.1.30", pairing.currentCode()!);
    expect(res.status).toBe(200);
    const setCookie = res.headers.get("Set-Cookie")!;
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Strict");
    expect(setCookie).toContain("Path=/");
    expect(setCookie).toContain("Max-Age=2592000");
    const value = /console_session=([0-9a-f]{64})/.exec(setCookie)![1]!;
    expect(await res.text()).not.toContain(value);
    const ok = await req(app, "192.168.1.30", "/api/console", { headers: { Cookie: `console_session=${value}` } });
    expect(ok.status).toBe(200);
    expect(await ok.text()).not.toContain(value);
  });

  it("同一組碼第二次送當錯誤", async () => {
    const { app, pairing } = setup();
    const code = pairing.currentCode()!;
    expect((await post(app, "192.168.1.30", code)).status).toBe(200);
    expect((await post(app, "192.168.1.31", code)).status).toBe(401);
  });

  it("錯 5 次：舊碼失效、印新碼、計數歸零", async () => {
    const { app, pairing, printed } = setup();
    const old = pairing.currentCode()!;
    const wrong = old === "000000" ? "111111" : "000000";
    for (let i = 0; i < 4; i++) expect((await post(app, "192.168.1.30", wrong)).status).toBe(401);
    expect(pairing.currentCode()).toBe(old);
    expect((await post(app, "192.168.1.30", wrong)).status).toBe(401);
    const fresh = pairing.currentCode()!;
    expect(printed.join("\n")).toContain(fresh);
    if (old !== fresh) expect((await post(app, "192.168.1.30", old)).status).toBe(401);
    expect((await post(app, "192.168.1.30", fresh)).status).toBe(200);
  });

  it("Origin 不對回 403 且不算錯誤", async () => {
    const { app, pairing } = setup();
    const code = pairing.currentCode()!;
    for (let i = 0; i < 6; i++) expect((await post(app, "192.168.1.30", "000000", "http://evil.example")).status).toBe(403);
    expect((await post(app, "192.168.1.30", "000000", null)).status).toBe(403);
    expect(pairing.currentCode()).toBe(code);
    expect((await post(app, "192.168.1.30", code)).status).toBe(200);
  });

  it("公網對端連 /pair 也是 403", async () => {
    const { app } = setup();
    expect((await req(app, "8.8.8.8", "/pair")).status).toBe(403);
  });
});
