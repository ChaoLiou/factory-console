import type { Hono } from "hono";
import type { Console, LoadEvent, LoadKey } from "../../shared/model.ts";
import type { OnProgress, ReadSource } from "../source/types.ts";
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

    const counter =
      (key: LoadKey): OnProgress =>
      (done, total) =>
        emit({ type: "count", key, done, total });

    async function run(): Promise<void> {
      const { reader, line } = opts;
      const info = opts.consoleInfo();
      emit({ type: "run", key: "console" });
      emit({ type: "done", key: "console", total: null, repo: info.repo });

      if (!reader || !line) {
        emit({ type: "run", key: "tasks" });
        emit({ type: "fail", key: "tasks", reason: "找不到讀取來源" });
        return;
      }

      const issuesP = stage("tasks", () => reader.listTasks(), (r) => r.length);
      const pullsP = stage("pulls", () => reader.listPulls(counter("pulls")), (r) => r.length);
      const specsP = stage("specs", () => reader.listSpecFiles(counter("specs")), (r) => r.length);
      const tracesP = stage("traces", () => line.traces(), () => null);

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

      const [{ issues, timelines, relationsP }, pulls, specs, traces] = await Promise.all([
        afterTasks,
        pullsP,
        specsP,
        tracesP,
      ]);

      let tasks;
      try {
        tasks = assembleTasks(issues, timelines, pulls, specs, line, traces);
      } catch (e) {
        emit({ type: "fail", key: "tasks", reason: message(e) });
        return;
      }
      emit({ type: "ready", info, tasks });

      const body = await relationsP;
      emit({ type: "done", key: "relations", total: issues.length });
      emit({ type: "relations", body });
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
