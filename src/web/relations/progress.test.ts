import { describe, expect, it } from "vitest";
import type { Task } from "../../shared/model.ts";
import { progress } from "./progress.ts";

const t = (number: number, state: "open" | "closed"): Task => ({ number, state }) as Task;

describe("progress", () => {
  it("0 ／ M：子任務都還開著", () => {
    expect(progress([1, 2, 3], [t(1, "open"), t(2, "open"), t(3, "open")])).toEqual({ closed: 0, total: 3 });
  });
  it("N ／ M：關掉的才算", () => {
    expect(progress([1, 2, 3], [t(1, "closed"), t(2, "open"), t(3, "closed")])).toEqual({ closed: 2, total: 3 });
  });
  it("子任務不在清單裡：不計入已關掉，也不計入總數", () => {
    expect(progress([1, 2, 99], [t(1, "closed"), t(2, "open"), t(50, "closed")])).toEqual({ closed: 1, total: 2 });
  });
});
