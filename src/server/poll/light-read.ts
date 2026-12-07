import type { PollResponse, Task } from "../../shared/model.ts";
import type { TraceIndex } from "../local/traces.ts";
import { assembleTasks, type LineContext } from "../routes/read.ts";
import type { ReadSource, SpecFile } from "../source/types.ts";
import type { Memo } from "./memo.ts";

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

// 輪詢用的輕量讀取。只讀，不讀關係。
// 任務清單、PR、時間線讀不到就丟例外（整次失敗）；規格與動作紀錄各自成敗，進 gaps。
// memo 沒給就每一項都直接讀（seed 模式讀檔，不暫存）。
export async function lightRead(
  reader: ReadSource,
  line: LineContext,
  now: string,
  memo?: Memo,
): Promise<Pick<PollResponse, "tasks" | "gaps">> {
  const gaps: PollResponse["gaps"] = [];

  const specsP: Promise<SpecFile[]> = (async () => {
    try {
      const files = reader.listSpecFilesLight
        ? await reader.listSpecFilesLight(memo?.knownSpecs() ?? new Map())
        : await reader.listSpecFiles();
      memo?.rememberSpecs(files);
      return files;
    } catch (e) {
      gaps.push({ key: "specs", reason: message(e) });
      return [];
    }
  })();

  const pullsP = reader.listPullsLight && memo ? reader.listPullsLight(memo.forRead(now)) : reader.listPulls();
  const timelinesP = reader.listTasks().then(async (issues) => ({
    issues,
    timelines: await Promise.all(
      issues.map((i) =>
        memo ? memo.timeline(i.number, i.updated_at, now, () => reader.getTimeline(i.number)) : reader.getTimeline(i.number),
      ),
    ),
  }));

  // 兩邊都先等，免得其中一邊失敗時另一邊成了沒人接的 rejection。
  const [read, pulls, specs] = await Promise.all([timelinesP, pullsP, specsP]);

  let traces: TraceIndex;
  try {
    traces = line.traces();
  } catch (e) {
    gaps.push({ key: "traces", reason: message(e) });
    traces = { get: () => [] };
  }

  const tasks: Task[] = assembleTasks(read.issues, read.timelines, pulls, specs, line, traces);
  return { tasks, gaps };
}
