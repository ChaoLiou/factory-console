// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Task } from "../../shared/model.ts";
import { cleanupTestRoots, createTestRoot } from "../testRoots.ts";
import { useRunningContainers } from "./useRunningContainers.ts";

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  vi.unstubAllGlobals();
  expect(cleanupTestRoots(), "測試結束時還有沒清掉的計時器").toBe(0);
  document.body.innerHTML = "";
});

function task(number: number, state: "running" | "queued" | "waiting" = "running"): Task {
  return {
    number,
    state: "open",
    place: { box: "實作", state, since: null },
  } as unknown as Task;
}

function ok(containers: { state: "running" | "failed"; started_at: string | null }[]): Response {
  return new Response(JSON.stringify({ status: "ok", containers }), { status: 200 });
}

function Probe({ tasks, now }: { tasks: Task[]; now: string }): React.ReactNode {
  const m = useRunningContainers(tasks, now);
  return <pre data-out>{JSON.stringify([...m.entries()])}</pre>;
}

const out = (host: HTMLElement): unknown => JSON.parse(host.querySelector("[data-out]")!.textContent!);

async function render(host: HTMLElement, tasks: Task[], now: string, root = createTestRoot(host)): Promise<ReturnType<typeof createTestRoot>> {
  await act(async () => {
    root.render(<Probe tasks={tasks} now={now} />);
  });
  return root;
}

describe("useRunningContainers", () => {
  it("讀到 ok：取最早的 running 容器的 started_at；failed 不算", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        ok([
          { state: "running", started_at: "2026-01-10T10:00:00Z" },
          { state: "running", started_at: "2026-01-10T09:00:00Z" },
          { state: "failed", started_at: "2026-01-10T01:00:00Z" },
        ]),
      ),
    );
    const host = document.body.appendChild(document.createElement("div"));
    await render(host, [task(4)], "t1");
    expect(out(host)).toEqual([[4, "2026-01-10T09:00:00Z"]]);
  });

  it("unreadable、請求失敗、沒有容器：該任務是 null", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("/5/")) return new Response(JSON.stringify({ status: "unreadable", reason: "x" }), { status: 200 });
      if (url.includes("/6/")) return new Response("no", { status: 500 });
      return ok([]);
    });
    vi.stubGlobal("fetch", fetchMock);
    const host = document.body.appendChild(document.createElement("div"));
    await render(host, [task(5), task(6), task(7)], "t1");
    expect(out(host)).toEqual([[5, null], [6, null], [7, null]]);
  });

  it("只問進行中的任務", async () => {
    const fetchMock = vi.fn(async () => ok([]));
    vi.stubGlobal("fetch", fetchMock);
    const host = document.body.appendChild(document.createElement("div"));
    await render(host, [task(1, "queued"), task(2, "waiting"), task(3)], "t1");
    expect(fetchMock.mock.calls.map((c) => (c as unknown[])[0])).toEqual(["/api/tasks/3/containers"]);
  });

  it("任務離開進行中後晚到的回應不採用", async () => {
    let release: (r: Response) => void = () => {};
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((r) => (release = r))));
    const host = document.body.appendChild(document.createElement("div"));
    const root = await render(host, [task(4)], "t1");
    await render(host, [task(4, "queued")], "t1", root);
    await act(async () => {
      release(ok([{ state: "running", started_at: "2026-01-10T09:00:00Z" }]));
    });
    expect(out(host)).toEqual([]);
    // 回到進行中也不會看到那一筆晚到的值
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));
    await render(host, [task(4)], "t2", root);
    expect(out(host)).toEqual([[4, null]]);
  });

  it("不自己開計時器：只在 now 變時重讀", async () => {
    const fetchMock = vi.fn(async () => ok([]));
    vi.stubGlobal("fetch", fetchMock);
    const setTimer = vi.spyOn(window, "setTimeout");
    const setTick = vi.spyOn(window, "setInterval");
    const host = document.body.appendChild(document.createElement("div"));
    const root = await render(host, [task(4)], "t1");
    await render(host, [task(4)], "t1", root);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await render(host, [task(4)], "t2", root);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(setTick).not.toHaveBeenCalled();
    expect(setTimer.mock.calls.length).toBe(0);
    setTimer.mockRestore();
    setTick.mockRestore();
  });
});
