// 對照 .factory/dispatch.py（只讀）。派工的規則改了，這一支要紅。
// 取不出來也是紅：不默默通過。

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { SPEC_NO_READ_PHASES, SPEC_PREAPPROVED_PHASES, WAIT_FOR_BLOCKERS } from "../server/line/place.ts";

const HINT = "派工的規則改了，要對照更新";

export interface DispatchRules {
  waitForBlockers: string[];
  noReadPhases: string[];
  preapprovedPhases: string[];
}

const strings = (s: string): string[] => [...s.matchAll(/"([^"]*)"/g)].map((m) => m[1]!);

// 從 dispatch.py 的原始碼取出兩條規則。取不出來就丟錯，訊息寫明原因。
export function extractRules(src: string): DispatchRules {
  const wait = /^WAIT_FOR_BLOCKERS\s*=\s*\{([^}]*)\}/m.exec(src);
  if (!wait) throw new Error(`取不出 WAIT_FOR_BLOCKERS。${HINT}`);

  const fn = /def spec_reads_code\(spec\):([\s\S]*?)(?=\n(?:def |class |[A-Za-z_]))/.exec(src);
  if (!fn) throw new Error(`取不出 spec_reads_code。${HINT}`);
  const body = fn[1]!;

  const noRead = /if phase in \(([^)]*)\):\s*\n\s*return False/.exec(body);
  const pre = /if phase in \(([^)]*)\):\s*\n\s*return bool\(spec\.get\("preapproved"\)\)/.exec(body);
  if (!noRead) throw new Error(`取不出 spec_reads_code 裡不用等的 phase。${HINT}`);
  if (!pre) throw new Error(`取不出 spec_reads_code 裡看 preapproved 的 phase。${HINT}`);
  if (!/^\s*if not spec:\s*\n\s*return False/m.test(body)) throw new Error(`spec_reads_code 沒有「沒有 spec 就不等」的那一條。${HINT}`);
  if (!/^\s*return True\s*$/m.test(body)) throw new Error(`spec_reads_code 沒有「其餘都要等」的那一條。${HINT}`);

  const waitForBlockers = strings(wait[1]!.replace(/'/g, '"'));
  if (waitForBlockers.length === 0) throw new Error(`WAIT_FOR_BLOCKERS 是空的。${HINT}`);
  return {
    waitForBlockers,
    noReadPhases: strings(noRead[1]!),
    preapprovedPhases: strings(pre[1]!),
  };
}

const sorted = (a: readonly string[]) => [...a].sort();
const ours = (): DispatchRules => ({
  waitForBlockers: sorted(WAIT_FOR_BLOCKERS),
  noReadPhases: sorted(SPEC_NO_READ_PHASES),
  preapprovedPhases: sorted(SPEC_PREAPPROVED_PHASES),
});
const normalize = (r: DispatchRules): DispatchRules => ({
  waitForBlockers: sorted(r.waitForBlockers),
  noReadPhases: sorted(r.noReadPhases),
  preapprovedPhases: sorted(r.preapprovedPhases),
});

const dispatchPath = resolve(import.meta.dirname, "..", "..", ".factory", "dispatch.py");
const real = readFileSync(dispatchPath, "utf8");

describe("對照 .factory/dispatch.py", () => {
  it("WAIT_FOR_BLOCKERS 與 spec_reads_code 的三條判斷，與 place.ts 的常數一致", () => {
    expect(normalize(extractRules(real))).toEqual(ours());
  });

  it("比對的一側改掉就紅：派工多一個要等的站", () => {
    const fake = real.replace(/WAIT_FOR_BLOCKERS = \{"fac-implement", "fac-spec"\}/, 'WAIT_FOR_BLOCKERS = {"fac-implement", "fac-spec", "fac-verify"}');
    expect(fake).not.toBe(real);
    expect(normalize(extractRules(fake))).not.toEqual(ours());
  });

  it("比對的一側改掉就紅：派工讓 implementing 也要等", () => {
    const fake = real.replace('if phase in ("implementing", "done"):', 'if phase in ("done",):');
    expect(fake).not.toBe(real);
    expect(normalize(extractRules(fake))).not.toEqual(ours());
  });

  it("比對的一側改掉就紅：派工讓 initialized 不再看 preapproved", () => {
    const fake = real.replace('("", "initialized")', '("",)');
    expect(fake).not.toBe(real);
    expect(normalize(extractRules(fake))).not.toEqual(ours());
  });

  it("取不出來就紅，並寫明要對照更新", () => {
    expect(() => extractRules(real.replace("WAIT_FOR_BLOCKERS", "WAIT_FOR_OTHERS"))).toThrow(HINT);
    expect(() => extractRules(real.replace("def spec_reads_code(spec):", "def spec_needs_code(spec):"))).toThrow(HINT);
    expect(() => extractRules(real.replace('if phase in ("implementing", "done"):', "if phase == 'done':"))).toThrow(HINT);
    expect(() => extractRules(real.replace("    if not spec:\n        return False\n    phase", "    phase"))).toThrow(HINT);
  });
});
