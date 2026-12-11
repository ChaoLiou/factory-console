import { describe, expect, it } from "vitest";
import { BoxIcon } from "../icons/index.ts";
import { GATE_NAMES } from "./gateTestKit.tsx";
import { stationOf } from "./stationOf.ts";

describe("stationOf", () => {
  it("gates.json 的每個格名拆出站名與格名，站名對到 BoxIcon", () => {
    expect(GATE_NAMES.length).toBeGreaterThan(0);
    for (const name of GATE_NAMES) {
      const r = stationOf(name);
      const [station, ...rest] = name.split("：");
      expect(r.station).toBe(station);
      expect(r.label).toBe(rest.join("："));
      expect(r.label).not.toBe("");
      expect(r.icon).toBe(BoxIcon[station as keyof typeof BoxIcon]);
      expect(r.icon).not.toBeNull();
    }
  });

  it("站名不在 BoxIcon：有站名、沒有圖示", () => {
    expect(stationOf("不存在的站：某格")).toEqual({ station: "不存在的站", label: "某格", icon: null });
    // 不能被原型鏈上的名字騙到。
    expect(stationOf("toString：某格").icon).toBeNull();
  });

  it("沒有冒號：站名為空，整個名字當格名", () => {
    expect(stationOf("某格")).toEqual({ station: "", label: "某格", icon: null });
  });
});
