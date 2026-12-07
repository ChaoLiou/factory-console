import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { SEED_FAIL_VALUES } from "../../web/load/useLoad.ts";
import { SEED_FAIL_KEYS } from "./load.ts";

const ROOT = resolve(import.meta.dirname, "..", "..", "..");

// contract.json 的 preview.scenarios 裡，how 寫到的 seed-fail 值。
function registered(): string[] {
  const contract = JSON.parse(readFileSync(resolve(ROOT, ".factory", "contract.json"), "utf8")) as {
    preview: { scenarios: { how: string }[] };
  };
  const out = new Set<string>();
  for (const s of contract.preview.scenarios) {
    const m = /seed-fail=([a-z,-]+)/.exec(s.how);
    if (m) for (const v of m[1]!.split(",")) out.add(v);
  }
  return [...out].sort();
}

describe("seed-fail 的三處白名單一致", () => {
  it("useLoad、server、contract.json 登記是同一組值", () => {
    const web = [...SEED_FAIL_VALUES].sort();
    const server = [...SEED_FAIL_KEYS].sort();
    expect(server).toEqual(web);
    expect(registered()).toEqual(server);
  });

  it("含 relations-no-credential", () => {
    expect(SEED_FAIL_KEYS).toContain("relations-no-credential");
    expect(SEED_FAIL_VALUES).toContain("relations-no-credential");
  });
});
