import type { MiddlewareHandler } from "hono";
import { OTHER_PATH } from "./record.ts";
import type { MonitorLogWriter } from "./writer.ts";

// 日誌中介層。next() 之後寫一行，寫入包在 try/catch，永遠不改變回應。
// 路徑只可能是路由註冊時的樣板或 (其他)，請求裡的編號、查詢參數進不來。
export function monitorLog(writer: MonitorLogWriter): MiddlewareHandler {
  return async (c, next) => {
    // Hono 只接 Error。丟出字串之類會一路穿出 next()，所以這裡自己接住、記下來、再丟回去。
    let escaped: { value: unknown } | undefined;
    try {
      await next();
    } catch (e) {
      escaped = { value: e };
      throw e;
    } finally {
      try {
        // next() 返回後 c.req.routePath 回到中介層自己的 "*"，要看 matchedRoutes。
        // matchedRoutes 含沒被執行的路由（最後那條靜態檔 "*" 也在裡面），所以取第一條不含 * 的樣板（這版 Hono 的 RouterRoute 沒有 isMiddleware）。
        const hit = c.req.matchedRoutes.find((r) => !r.path.includes("*"));
        const err: unknown = escaped ? escaped.value : c.error;
        const kind = err === undefined || err === null ? "" : err instanceof Error ? err.constructor.name : "NonError";
        writer.write({
          t: new Date().toISOString(),
          path: hit ? hit.path : OTHER_PATH,
          status: escaped ? 500 : c.res.status,
          kind,
        });
      } catch {
        // 日誌壞了不影響回應。
      }
    }
  };
}
