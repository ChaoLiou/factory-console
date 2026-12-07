import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { monitorLog } from "./middleware.ts";
import type { MonitorLogLine } from "./record.ts";
import type { MonitorLogWriter } from "./writer.ts";

function setup() {
  const lines: MonitorLogLine[] = [];
  const writer: MonitorLogWriter = { write: (l) => void lines.push(l) };
  const app = new Hono();
  app.use("*", monitorLog(writer));
  // 模仿 app.ts：另一個中介層、API 路由、最後一條靜態檔路由。
  app.use("*", async (c, next) => {
    if (c.req.path === "/blocked") return c.text("擋下", 403);
    await next();
  });
  app.get("/api/health", (c) => c.text("ok"));
  app.post("/api/tasks/:number/answer", (c) => c.json({ ok: true }));
  app.post("/api/tasks/:number/send", (c) => c.json({ ok: false, error: "送出失敗" }));
  app.get("/api/boom", () => {
    throw new TypeError("秘密訊息 12345");
  });
  app.get("/api/boom-string", () => {
    throw "秘密字串";
  });
  app.get("/api/five", (c) => c.json({ ok: false }, 500));
  app.get("*", (c) => c.text("靜態檔"));
  app.notFound((c) => c.text("找不到", 404));
  return { app, lines };
}

describe("monitorLog 中介層", () => {
  it("正常請求寫一行，四個欄位，kind 空字串", async () => {
    const { app, lines } = setup();
    const res = await app.request("/api/health");
    expect(res.status).toBe(200);
    expect(lines).toHaveLength(1);
    expect(Object.keys(lines[0]!).sort()).toEqual(["kind", "path", "status", "t"]);
    expect(lines[0]).toMatchObject({ path: "/api/health", status: 200, kind: "" });
    expect(Number.isNaN(Date.parse(lines[0]!.t))).toBe(false);
  });

  it("真實任務編號與查詢參數不進日誌，記樣板（next() 之後要用 matchedRoutes）", async () => {
    const { app, lines } = setup();
    await app.request("/api/tasks/98765/answer?secret=abc", { method: "POST" });
    expect(lines[0]!.path).toBe("/api/tasks/:number/answer");
    const whole = JSON.stringify(lines[0]);
    expect(whole).not.toContain("98765");
    expect(whole).not.toContain("secret");
    expect(whole).not.toContain("abc");
  });

  it("靜態檔與 404 的 path 是 (其他)", async () => {
    const { app, lines } = setup();
    await app.request("/assets/index-abc123.js");
    await app.request("/api/not-here", { method: "DELETE" });
    expect(lines.map((l) => l.path)).toEqual(["(其他)", "(其他)"]);
    expect(lines[1]!.status).toBe(404);
  });

  it("路由丟例外：回 500，kind 是類別名稱，沒有訊息", async () => {
    const { app, lines } = setup();
    const res = await app.request("/api/boom");
    expect(res.status).toBe(500);
    expect(lines[0]).toMatchObject({ path: "/api/boom", status: 500, kind: "TypeError" });
    expect(JSON.stringify(lines[0])).not.toContain("秘密");
    expect(JSON.stringify(lines[0])).not.toContain("12345");
  });

  it("丟字串：kind 是 NonError", async () => {
    const { app, lines } = setup();
    await expect(app.request("/api/boom-string")).rejects.toBe("秘密字串");
    expect(lines[0]).toMatchObject({ path: "/api/boom-string", status: 500, kind: "NonError" });
    expect(JSON.stringify(lines[0])).not.toContain("秘密");
  });

  it("路由回 { ok:false }：kind 空字串", async () => {
    const { app, lines } = setup();
    const res = await app.request("/api/tasks/1/send", { method: "POST" });
    expect(res.status).toBe(200);
    expect(lines[0]).toMatchObject({ status: 200, kind: "" });
  });

  it("路由自己回 500：kind 空字串，status 500", async () => {
    const { app, lines } = setup();
    await app.request("/api/five");
    expect(lines[0]).toMatchObject({ status: 500, kind: "" });
  });

  it("被後面的中介層擋下的請求也記一行，status 403", async () => {
    const { app, lines } = setup();
    const res = await app.request("/blocked");
    expect(res.status).toBe(403);
    expect(lines).toHaveLength(1);
    expect(lines[0]!.status).toBe(403);
  });

  it("writer 丟出時不改變回應", async () => {
    const app = new Hono();
    app.use("*", monitorLog({ write: () => { throw new Error("壞了"); } }));
    app.get("/x", (c) => c.text("ok"));
    const res = await app.request("/x");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("ok");
  });
});
