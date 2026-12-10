import type { Hono } from "hono";
import type { PollResponse } from "../../shared/model.ts";
import type { Source } from "../config.ts";
import { lightRead } from "../poll/light-read.ts";
import { createMemo } from "../poll/memo.ts";
import { applyChange, gatesToClose, resolveSeedScript } from "../poll/overlay.ts";
import { closeSpecGates } from "../source/seed.ts";
import type { ReadSource } from "../source/types.ts";
import type { LineContext } from "./read.ts";

// 預覽模擬的失敗，訊息寫死，不含路徑與憑證。
const SIM_FAIL = "預覽模擬的讀取失敗";

// 首頁每 30 秒重讀。只有 GET，不送任何 GitHub 事件，不寫檔。
// 暫存只在這個行程的記憶體裡；seed 模式讀檔，不暫存。見 specs/pipeline-standing/design.md 6.1。
export function registerPollRoutes(
  app: Hono,
  opts: {
    reader: ReadSource | undefined;
    line: LineContext | undefined;
    source: Source;
    now: () => string;
    seedDir?: string;
  },
): void {
  const memo = createMemo();

  app.get("/api/poll", async (c) => {
    const { reader, line } = opts;
    if (!reader || !line) return c.text("找不到", 404);

    // 模擬參數只有 seed 模式才讀，github 模式連看都不看。
    const sim =
      opts.source === "seed" && opts.seedDir
        ? resolveSeedScript(opts.seedDir, c.req.query("seed-script"), c.req.query("step"))
        : { fail: false as const };
    if (sim.fail) return c.text(SIM_FAIL, 502);

    try {
      const now = opts.now();
      const source =
        "change" in sim && sim.change
          ? closeSpecGates(applyChange(reader, sim.change), gatesToClose(sim.change))
          : reader;
      const read = await lightRead(source, line, now, opts.source === "seed" ? undefined : memo);
      // 額度在讀完之後才問：這一次讀的標頭才算數。沒有就不放這個欄位。
      const rate = reader.rateLimit?.();
      const body: PollResponse = { now, ...read, ...(rate ? { rate } : {}) };
      c.header("Cache-Control", "no-store");
      return c.json(body);
    } catch (e) {
      // 額度用完才帶重置時間。只複製這一個值，不轉任何 GitHub 的標頭。
      const rate = reader.rateLimit?.();
      if (rate && rate.remaining <= 0) c.header("X-GitHub-Reset", rate.reset);
      return c.text(`讀取失敗：${e instanceof Error ? e.message : String(e)}`, 502);
    }
  });
}
