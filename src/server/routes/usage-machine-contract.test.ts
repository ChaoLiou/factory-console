import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SEED_USAGE_VALUES as WEB_VALUES } from "../../web/usage/api.ts";
import { SEED_USAGE_VALUES as SERVER_VALUES } from "./usage.ts";

const root = join(import.meta.dirname, "..", "..", "..");
const NEW_VALUES = ["machine-warn", "machine-full", "machine-warming", "fail-machine"];

describe("usage-machine 的 contract.json 與前後端放行清單", () => {
  const contract = JSON.parse(readFileSync(join(root, ".factory", "contract.json"), "utf8")) as {
    preview: { scenarios: { name: string; how: string; from: string }[] };
  };
  const added = contract.preview.scenarios.filter((s) => s.from === "specs/usage-machine/");

  it("多四條，how 裡的值都是 design 列的", () => {
    expect(added).toHaveLength(4);
    const used = added.map((s) => /\?seed-usage=([\w-]+)/.exec(s.how)?.[1]);
    expect(used.sort()).toEqual([...NEW_VALUES].sort());
  });

  it("前後端的放行清單都有這四個值", () => {
    for (const v of NEW_VALUES) {
      expect(SERVER_VALUES as readonly string[]).toContain(v);
      expect(WEB_VALUES as readonly string[]).toContain(v);
    }
  });
});
