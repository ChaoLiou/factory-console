import { describe, expect, it } from "vitest";
import { compareSeverity, deriveSeverity, SEVERITY, SEVERITY_LABELS, type SeverityView } from "./severity.ts";

const view = (level: SeverityView["level"]): SeverityView => ({ level, labels: [], conflict: false });

describe("deriveSeverity", () => {
  it("沒有任何等級標籤：level 是 null", () => {
    expect(deriveSeverity([])).toEqual({ level: null, labels: [], conflict: false });
    expect(deriveSeverity(["fac-ready", "fac-kind-bug"])).toEqual({ level: null, labels: [], conflict: false });
  });

  it("剛好一個：那一級", () => {
    expect(deriveSeverity(["fac-ready", "sev-major"])).toEqual({ level: "major", labels: ["sev-major"], conflict: false });
    expect(deriveSeverity(["sev-normal"]).level).toBe("normal");
    expect(deriveSeverity(["sev-notice"]).level).toBe("notice");
    expect(deriveSeverity(["sev-important"]).level).toBe("important");
  });

  it("兩個以上：level 是 null、conflict、labels 列出全部", () => {
    expect(deriveSeverity(["sev-normal", "fac-ready", "sev-major"])).toEqual({
      level: null,
      labels: ["sev-normal", "sev-major"],
      conflict: true,
    });
  });

  it("同一個標籤重複出現也算兩個以上", () => {
    expect(deriveSeverity(["sev-major", "sev-major"]).conflict).toBe(true);
  });

  it("不在表上的 sev-foo 當沒有，不猜", () => {
    expect(deriveSeverity(["sev-foo"])).toEqual({ level: null, labels: [], conflict: false });
    expect(deriveSeverity(["sev-foo", "sev-major"]).level).toBe("major");
    expect(deriveSeverity(["SEV-MAJOR", "sev-major "]).level).toBeNull();
  });

  it("標籤名稱對照表是 sev- 開頭，不沾 fac-", () => {
    expect(SEVERITY_LABELS).toEqual(["sev-normal", "sev-notice", "sev-important", "sev-major"]);
    for (const l of SEVERITY_LABELS) expect(l.startsWith("fac-")).toBe(false);
  });

  it("兩軸對照：最高級是大範圍加難撤銷，最低級是小範圍加好撤銷", () => {
    expect(SEVERITY.major).toMatchObject({ name: "重大", scope: "大範圍", reversibility: "難撤銷" });
    expect(SEVERITY.normal).toMatchObject({ name: "一般", scope: "小範圍", reversibility: "好撤銷" });
    expect(SEVERITY.notice).toMatchObject({ name: "留意", scope: "大範圍", reversibility: "好撤銷" });
    expect(SEVERITY.important).toMatchObject({ name: "重要", scope: "小範圍", reversibility: "難撤銷" });
  });
});

describe("compareSeverity", () => {
  it("順序是重大、重要、留意、一般、null", () => {
    const shuffled = [view(null), view("normal"), view("major"), view("notice"), view("important")];
    const sorted = [...shuffled].sort(compareSeverity).map((v) => v.level);
    expect(sorted).toEqual(["major", "important", "notice", "normal", null]);
  });

  it("負數表示 a 排前面", () => {
    expect(compareSeverity(view("major"), view("normal"))).toBeLessThan(0);
    expect(compareSeverity(view("normal"), view("major"))).toBeGreaterThan(0);
    expect(compareSeverity(view("normal"), view(null))).toBeLessThan(0);
    expect(compareSeverity(view(null), view("normal"))).toBeGreaterThan(0);
  });

  it("同級回 0，含兩個 null", () => {
    expect(compareSeverity(view("notice"), view("notice"))).toBe(0);
    expect(compareSeverity(view(null), view(null))).toBe(0);
  });

  it("矛盾與沒標籤排序上同為 null", () => {
    const conflict = deriveSeverity(["sev-normal", "sev-major"]);
    expect(compareSeverity(conflict, view(null))).toBe(0);
  });

  it("全部 null 時，排的結果與不排一樣", () => {
    const items = [5, 3, 9, 1, 7].map((n) => ({ n, severity: view(null) }));
    const sorted = [...items].sort((a, b) => compareSeverity(a.severity, b.severity));
    expect(sorted.map((i) => i.n)).toEqual(items.map((i) => i.n));
  });
});
