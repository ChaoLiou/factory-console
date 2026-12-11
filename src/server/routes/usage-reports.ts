import type { Hono } from "hono";
import {
  REPORT_METRIC_NAMES,
  type ReportBody,
  type ReportMetric,
  type ReportsResponse,
} from "../../shared/model.ts";
import type { Source } from "../config.ts";
import { readJsonCached, type FsCache } from "../local/fs-cache.ts";
import { computeNext, listReports, parseMetrics, readReport } from "../local/reports.ts";

// 用量頁最後一區讀的目錄與檔案。由 main.ts 注入：github 模式指到 <local_path>/docs/reports，seed 模式指到 seed/。
export interface ReportsDirs {
  reportsDir: string;
  configFile?: string;
  // 只有 seed 模式有。extreme 情境讀它，不讀預設那一份。
  extremeDir?: string;
}

export interface UsageReportsRouteOptions {
  source: Source;
  now: () => string;
  // 沒給就什麼都讀不到：ok: false。
  dirs?: ReportsDirs;
  // 報告與 factory.json 的讀取用的快取。測試換成數呼叫次數的那一個；沒給就用共用的。
  cache?: Pick<FsCache, "listDirCached" | "readTextCached" | "readJsonCached">;
}

// 預覽情境，只有 seed 模式讀。其餘的值丟掉。
export const SEED_REPORTS_VALUES = ["overdue", "one", "empty", "fail", "fail-file", "extreme"] as const;
type SeedValue = (typeof SEED_REPORTS_VALUES)[number];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

function scenarios(raw: string | undefined): Set<SeedValue> {
  const out = new Set<SeedValue>();
  for (const part of (raw ?? "").split(",")) {
    const v = part.trim();
    if ((SEED_REPORTS_VALUES as readonly string[]).includes(v)) out.add(v as SeedValue);
  }
  return out;
}

// 缺、壞、讀不到都是 undefined，由 computeNext 當 no-interval。不用預設值。
function readEvery(file: string | undefined, read: (p: string) => unknown): unknown {
  if (file === undefined) return undefined;
  try {
    return (read(file) as { monitor?: { report_every_days?: unknown } } | null)?.monitor?.report_every_days;
  } catch {
    return undefined;
  }
}

function unreadable(): ReportMetric[] {
  return REPORT_METRIC_NAMES.map((name): ReportMetric => ({ name, readable: false }));
}

interface View {
  ok: boolean;
  dates: string[];
  dir: string;
  // fail-file：最舊一份讀不到。
  broken: string | null;
}

// 只有 GET。只讀記憶體與本機檔案，沒有任何路徑會打 GitHub。回應沒有檔案路徑。
export function registerUsageReportsRoutes(app: Hono, opts: UsageReportsRouteOptions): void {
  const readJson = opts.cache?.readJsonCached ?? readJsonCached;
  const reportCache = opts.cache ? { listDirCached: opts.cache.listDirCached, readTextCached: opts.cache.readTextCached } : undefined;

  function view(want: Set<SeedValue>): View | null {
    const dirs = opts.dirs;
    if (!dirs || want.has("fail")) return null;
    const dir = want.has("extreme") && dirs.extremeDir !== undefined ? dirs.extremeDir : dirs.reportsDir;
    // 目錄不存在是 ok: true 空清單，所以 seed 專用的目錄沒有也不算失敗。
    const listed = listReports(dir, reportCache);
    if (!listed.ok) return null;
    let dates = want.has("empty") ? [] : listed.dates;
    if (want.has("one")) dates = dates.slice(0, 1);
    const broken = want.has("fail-file") && dates.length > 0 ? dates[dates.length - 1]! : null;
    return { ok: true, dates, dir, broken };
  }

  function contentOf(v: View, date: string): string | null {
    if (v.broken === date) return null;
    return readReport(v.dir, date, reportCache);
  }

  app.get("/api/usage/reports", (c) => {
    c.header("Cache-Control", "no-store");
    const want = opts.source === "seed" ? scenarios(c.req.query("seed-reports")) : new Set<SeedValue>();
    try {
      const v = view(want);
      if (v === null) return c.json({ ok: false } satisfies ReportsResponse);
      const parsed = Date.parse(opts.now());
      const base = Number.isNaN(parsed) ? Date.now() : parsed;
      const nowMs = want.has("overdue") ? base + 10 * DAY_MS : base;
      const latestDate = v.dates[0] ?? null;
      const every = readEvery(opts.dirs?.configFile, (p) => readJson(p));
      const content = latestDate === null ? null : contentOf(v, latestDate);
      const body: ReportsResponse = {
        ok: true,
        dates: v.dates,
        next: computeNext(latestDate, every, nowMs),
        latest: latestDate === null ? null : { date: latestDate, content },
        metrics: latestDate === null ? null : content === null ? unreadable() : parseMetrics(content),
      };
      return c.json(body);
    } catch {
      return c.json({ ok: false } satisfies ReportsResponse);
    }
  });

  // :date 只當清單的鍵。不合形狀或不在清單，與讀不到同樣回 content: null。
  app.get("/api/usage/reports/:date", (c) => {
    c.header("Cache-Control", "no-store");
    const date = c.req.param("date");
    const want = opts.source === "seed" ? scenarios(c.req.query("seed-reports")) : new Set<SeedValue>();
    try {
      const v = view(want);
      if (v === null) return c.json({ ok: false, date, content: null } satisfies ReportBody);
      const found = DATE_RE.test(date) && v.dates.includes(date);
      const content = found ? contentOf(v, date) : null;
      return c.json({ ok: true, date, content } satisfies ReportBody);
    } catch {
      return c.json({ ok: false, date, content: null } satisfies ReportBody);
    }
  });
}
