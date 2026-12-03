import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { dispatchStatePath, readDispatchState } from "../local/dispatch-state.ts";
import { createSeedSource } from "./seed.ts";

const SEED = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "seed");
const src = createSeedSource(SEED);

describe("seed 來源：跟 github 一樣的形狀", () => {
  it("任務開著的與關掉的都有", async () => {
    const tasks = await src.listTasks();
    expect(tasks.some((t) => t.state === "open")).toBe(true);
    expect(tasks.some((t) => t.state === "closed")).toBe(true);
    for (const t of tasks) {
      expect(typeof t.number).toBe("number");
      expect(Array.isArray(t.labels)).toBe(true);
    }
  });

  it("每一筆任務都有 timeline", async () => {
    for (const t of await src.listTasks()) {
      const tl = await src.getTimeline(t.number);
      expect(tl.length).toBeGreaterThan(0);
    }
  });

  it("PR 有 head、CI、留言；diff 讀得到", async () => {
    const pulls = await src.listPulls();
    expect(pulls.length).toBeGreaterThanOrEqual(2);
    for (const p of pulls) {
      expect(p.head_sha).toMatch(/^[0-9a-f]{40}$/);
      expect((await src.getDiff(p.number))?.startsWith("diff --git")).toBe(true);
      expect((await src.getPull(p.number))?.number).toBe(p.number);
    }
    expect(await src.getPull(99999)).toBeUndefined();
    expect(await src.getDiff(99999)).toBeUndefined();
  });

  it("specs 有 spec.json 與三份文件，帶 sha", async () => {
    const files = await src.listSpecFiles();
    expect(files.some((f) => f.path.endsWith("/spec.json"))).toBe(true);
    expect(files.some((f) => f.path.endsWith("/design.md"))).toBe(true);
    for (const f of files) expect(f.sha).toMatch(/^[0-9a-f]{40}$/);
  });

  it("證據讀得到，壞路徑讀不到", async () => {
    const pulls = await src.listPulls();
    const withEvidence = [];
    for (const p of pulls) if ((await src.listEvidence(p.number)).length > 0) withEvidence.push(p);
    expect(withEvidence.length).toBeGreaterThanOrEqual(2);
    const p = withEvidence[0]!;
    const first = (await src.listEvidence(p.number))[0]!;
    const blob = await src.readEvidence(p.number, first.name);
    expect(blob?.data.length).toBe(first.size);
    expect(await src.readEvidence(p.number, "../../issues.json")).toBeUndefined();
    expect(await src.readEvidence(p.number, "nope.png")).toBeUndefined();
  });
});

describe("seed 模式下的 local 檔案", () => {
  it("dispatchStatePath：seed 讀 seed/，github 讀 local_path 底下", () => {
    expect(dispatchStatePath({ source: "seed", local_path: "/x", seedDir: "/s" })).toBe("/s/dispatch-state.json");
    expect(dispatchStatePath({ source: "github", local_path: "/x", seedDir: "/s" })).toBe(
      "/x/.factory/dispatch-state.json",
    );
  });

  it("seed/dispatch-state.json 兩種格式都有", () => {
    const state = readDispatchState(join(SEED, "dispatch-state.json"));
    const records = Object.values(state);
    expect(records.some((r) => r.label !== undefined && r.phase === undefined)).toBe(true);
    expect(records.some((r) => r.phase !== undefined && r.marks !== undefined)).toBe(true);
  });
});
