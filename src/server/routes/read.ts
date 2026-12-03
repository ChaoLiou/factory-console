import { extname, resolve, sep } from "node:path";
import type { Hono } from "hono";
import type { ReadSource } from "../source/types.ts";

// 證據型別：只認 png、jpeg、webm、mp4、md、txt，其他一律當純文字送。
const EVIDENCE_MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webm": "video/webm",
  ".mp4": "video/mp4",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

// 證據路徑：有 ..、反斜線、空位元組、或解析後跑出基底，一律不合法。
export function isSafeEvidencePath(raw: string): boolean {
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return false;
  }
  if (decoded === "" || decoded.includes("\0") || decoded.includes("\\")) return false;
  if (decoded.split("/").some((seg) => seg === ".." || seg === "")) return false;
  const base = resolve("/evidence-base");
  const full = resolve(base, decoded);
  return full.startsWith(base + sep);
}

// 全部 GET 的 API。這一塊只有 B2 的兩條，B3 再加。
export function registerReadRoutes(app: Hono, reader: ReadSource | undefined): void {
  app.get("/api/pulls/:number/diff", async (c) => {
    if (!/^\d+$/.test(c.req.param("number"))) return c.text("PR 編號不合法", 400);
    if (!reader) return c.text("找不到", 404);
    try {
      const diff = await reader.getDiff(Number(c.req.param("number")));
      if (diff === undefined) return c.text("找不到", 404);
      return c.text(diff);
    } catch (e) {
      return c.text(`讀取失敗：${e instanceof Error ? e.message : String(e)}`, 502);
    }
  });

  app.get("/api/pulls/:number/evidence/*", async (c) => {
    const prefix = `/api/pulls/${c.req.param("number")}/evidence/`;
    const rest = c.req.path.startsWith(prefix) ? c.req.path.slice(prefix.length) : "";
    if (!/^\d+$/.test(c.req.param("number")) || !isSafeEvidencePath(rest)) {
      return c.text("證據路徑不合法", 400);
    }
    if (!reader) return c.text("找不到", 404);
    try {
      const blob = await reader.readEvidence(Number(c.req.param("number")), decodeURIComponent(rest));
      if (!blob) return c.text("找不到", 404);
      return new Response(blob.data as BodyInit, {
        headers: {
          "Content-Type": EVIDENCE_MIME[extname(blob.name).toLowerCase()] ?? "text/plain; charset=utf-8",
        },
      });
    } catch (e) {
      return c.text(`讀取失敗：${e instanceof Error ? e.message : String(e)}`, 502);
    }
  });
}
