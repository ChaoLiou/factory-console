import type { Context, Hono } from "hono";
import type { EventContext } from "../events/context.ts";
import { approveGate, editSpecFile, returnGate } from "../specs/specs.ts";

export const NO_CREDENTIAL = "沒有憑證，按鈕不會送出";

const bad = (c: Context, error: string) => c.json({ ok: false, error }, 400);

// 請求內容必須是一個 JSON 物件。其他都當壞掉。
async function bodyOf(c: Context): Promise<Record<string, unknown> | undefined> {
  try {
    const b: unknown = await c.req.json();
    return typeof b === "object" && b !== null && !Array.isArray(b) ? (b as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

// 送 GitHub 事件的 POST。這一塊只有規格的三條，B7 會往這裡加。
// 每一條的路徑上只有一個目標；請求內容不收 repo。
export function registerActionRoutes(app: Hono, events: EventContext, hasCredential: () => boolean): void {
  // 沒有憑證時不打 GitHub，也不讀請求。
  const guarded = (handle: (c: Context, body: Record<string, unknown>) => Promise<Response>) => async (c: Context) => {
    if (!hasCredential()) return c.json({ ok: false, error: NO_CREDENTIAL });
    const body = await bodyOf(c);
    if (!body) return bad(c, "請求內容要是一個 JSON 物件");
    try {
      return await handle(c, body);
    } catch (e) {
      return c.json({ ok: false, error: `送出失敗：${e instanceof Error ? e.message : String(e)}` });
    }
  };

  app.post(
    "/api/specs/:feature/files/:file",
    guarded(async (c, b) => {
      if (typeof b.content !== "string" || typeof b.sha !== "string") return bad(c, "要有字串的 content 與 sha");
      return c.json(await editSpecFile(events, c.req.param("feature") ?? "", c.req.param("file") ?? "", { content: b.content, sha: b.sha }));
    }),
  );

  app.post(
    "/api/specs/:feature/approve",
    guarded(async (c, b) => {
      if (typeof b.gate !== "string" || typeof b.sha !== "string" || typeof b.doc_sha !== "string") {
        return bad(c, "要有字串的 gate、sha 與 doc_sha");
      }
      return c.json(await approveGate(events, c.req.param("feature") ?? "", { gate: b.gate, sha: b.sha, doc_sha: b.doc_sha }));
    }),
  );

  app.post(
    "/api/specs/:feature/return",
    guarded(async (c, b) => {
      if (
        typeof b.gate !== "string" ||
        typeof b.sha !== "string" ||
        typeof b.doc_sha !== "string" ||
        typeof b.reason !== "string"
      ) {
        return bad(c, "要有字串的 gate、sha、doc_sha 與 reason");
      }
      return c.json(
        await returnGate(events, c.req.param("feature") ?? "", { gate: b.gate, sha: b.sha, doc_sha: b.doc_sha, reason: b.reason }),
      );
    }),
  );
}
