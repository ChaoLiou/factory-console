import type { Hono } from "hono";
import type { Console, LoadEvent, LoadKey } from "../../shared/model.ts";
import type { TraceIndex } from "../local/traces.ts";
import type { OnProgress, ReadSource, SpecFile } from "../source/types.ts";
import { assembleTasks, readRelations, readTimelines, type LineContext } from "./read.ts";

// 擋住進入的某一類失敗後丟這個，讓其他類停手。事件已經送出，不再有第二個。
const STOP = Symbol("stop");

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

// 打開控制台那一次的讀取。一行一個 LoadEvent。順序與規則見 specs/console-loading/design.md 6.1。
export function registerLoadRoutes(
  app: Hono,
  opts: { reader: ReadSource | undefined; line: LineContext | undefined; consoleInfo: () => Console },
): void {
  app.get("/api/load", () => {
    const enc = new TextEncoder();
    let stopped = false;
    let controller: ReadableStreamDefaultController<Uint8Array>;

    const emit = (e: LoadEvent): void => {
      if (!stopped) controller.enqueue(enc.encode(`${JSON.stringify(e)}\n`));
    };

    // 擋住進入的一類。真的讀回來才送 done；丟例外就送 fail、其他類停手。
    async function stage<T>(key: LoadKey, read: () => Promise<T> | T, total: (r: T) => number | null): Promise<T> {
      emit({ type: "run", key });
      let result: T;
      try {
        result = await read();
      } catch (e) {
        emit({ type: "fail", key, reason: message(e) });
        stopped = true;
        throw STOP;
      }
      if (stopped) throw STOP;
      emit({ type: "done", key, total: total(result) });
      return result;
    }

    // 不擋進入的一類。丟例外就送那一類的 fail，不關串流、不讓其他類停手。
    async function lateStage<T>(
      key: LoadKey,
      read: () => Promise<T> | T,
      total: (r: T) => number | null,
    ): Promise<{ ok: true; v: T } | { ok: false }> {
      emit({ type: "run", key });
      try {
        const v = await read();
        emit({ type: "done", key, total: total(v) });
        return { ok: true, v };
      } catch (e) {
        emit({ type: "fail", key, reason: message(e) });
        return { ok: false };
      }
    }

    const counter =
      (key: LoadKey): OnProgress =>
      (done, total) =>
        emit({ type: "count", key, done, total });

    async function run(): Promise<void> {
      const { reader, line } = opts;
      emit({ type: "run", key: "console" });
      let info: Console;
      try {
        info = opts.consoleInfo();
      } catch (e) {
        emit({ type: "fail", key: "console", reason: message(e) });
        return;
      }
      emit({ type: "done", key: "console", total: null, repo: info.repo });

      if (!reader || !line) {
        emit({ type: "run", key: "tasks" });
        emit({ type: "fail", key: "tasks", reason: "找不到讀取來源" });
        return;
      }

      const issuesP = stage("tasks", () => reader.listTasks(), (r) => r.length);
      const pullsP = stage("pulls", () => reader.listPulls(counter("pulls")), (r) => r.length);
      // 不擋進入的兩類：丟例外只送那一類的 fail，不關串流。結果記在 late 裡，ready 時看有沒有讀完。
      const late: { specs?: { ok: true; v: SpecFile[] } | { ok: false }; traces?: { ok: true; v: TraceIndex } | { ok: false } } = {};
      const specsP = lateStage("specs", () => reader.listSpecFiles(counter("specs")), (r) => r.length).then((r) => {
        late.specs = r;
        return r;
      });
      const tracesP = lateStage("traces", () => line.traces(), () => null).then((r) => {
        late.traces = r;
        return r;
      });

      // tasks 完成後，timeline 與 relations 同時開始。relations 不擋進入。
      const afterTasks = issuesP.then(async (issues) => {
        emit({ type: "run", key: "relations" });
        const relationsP = readRelations(reader, issues, counter("relations"));
        const timelines = await stage(
          "timeline",
          () => readTimelines(reader, issues, counter("timeline")),
          () => issues.length,
        );
        return { issues, timelines, relationsP };
      });

      // 擋住進入的四類都 done 才送 ready。
      const [{ issues, timelines, relationsP }, pulls] = await Promise.all([afterTasks, pullsP]);

      const noTraces: TraceIndex = { get: () => [] };
      // 兩類在 ready 之前就都完成：直接帶完整的。否則先用空的規格與空的動作紀錄組。
      const full = late.specs?.ok && late.traces?.ok ? { specs: late.specs.v, traces: late.traces.v } : null;
      try {
        const tasks = assembleTasks(issues, timelines, pulls, full?.specs ?? [], line, full?.traces ?? noTraces);
        emit({ type: "ready", info, tasks });
      } catch (e) {
        emit({ type: "fail", key: "tasks", reason: message(e) });
        return;
      }

      // 兩類都讀完而且都成功，才用真的資料再組一次，送一次 tasks 事件。與關係同時進行，不互等。
      const completeP =
        full !== null
          ? Promise.resolve()
          : Promise.all([specsP, tracesP]).then(([s, t]) => {
              if (!s.ok || !t.ok) return;
              try {
                emit({ type: "tasks", tasks: assembleTasks(issues, timelines, pulls, s.v, line, t.v) });
              } catch (e) {
                // 壞的是組任務清單，標在 tasks，原因照原文。
                emit({ type: "fail", key: "tasks", reason: message(e) });
              }
            });

      const relationsDone = relationsP.then((body) => {
        emit({ type: "done", key: "relations", total: issues.length });
        emit({ type: "relations", body });
      });
      await Promise.all([completeP, relationsDone]);
    }

    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        controller = c;
        run()
          .catch((e: unknown) => {
            if (e !== STOP) {
              // 沒有預期到的例外：沒有哪一類可以掛，照 tasks 的 fail 送，原因原文。
              emit({ type: "fail", key: "tasks", reason: message(e) });
            }
          })
          .finally(() => {
            stopped = true;
            try {
              c.close();
            } catch {
              // 對方已經取消
            }
          });
      },
      cancel() {
        stopped = true;
      },
    });

    return new Response(stream, {
      headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
    });
  });
}
