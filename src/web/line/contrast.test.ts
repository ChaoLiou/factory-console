import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// 從 styles.css 讀六個變數，量亮暗兩種模式的對比（WCAG 相對亮度）。
const css = readFileSync(join(import.meta.dirname, "..", "styles.css"), "utf8");

function vars(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  const body = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries([...body.matchAll(/--line-([a-z-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1]!, m[2]!]));
}

const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const ratio = (a: string, b: string): number => {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

const MODES = {
  light: { v: vars(":root"), page: "#ffffff", onFill: "#ffffff", onUnvisited: "#495057" },
  dark: { v: vars(':root[data-mantine-color-scheme="dark"]'), page: "#1a1b1e", onFill: "#101113", onUnvisited: "#a6a7ab" },
} as const;

// 一個樣子的底色與外框，從 styles.css 讀。變數換成值，這樣兩個變數同值也會被抓到。
function look(name: string): { fill: string; border: string } {
  const m = css.match(new RegExp(`\\.station\\.${name}[,\\s][^{]*\\{([^}]*)\\}`));
  const body = m?.[1] ?? "";
  const root = vars(":root");
  const decl = (prop: string): string => {
    const v = body.match(new RegExp(`(?:^|[\\s;])${prop}:\\s*([^;]+);`))?.[1]?.trim() ?? "none";
    return v.replace(/var\(--line-([a-z-]+)\)/g, (_, k: string) => root[k] ?? "?");
  };
  return { fill: decl("background"), border: decl("border") };
}

describe("走過、現在、異常不只靠顏色分（R6.8）", () => {
  const names = ["visited", "current", "anomaly"] as const;
  for (const [a, b] of [["visited", "current"], ["visited", "anomaly"], ["current", "anomaly"]] as const) {
    it(`${a} 與 ${b}：底色或外框至少一樣不同`, () => {
      const x = look(a);
      const y = look(b);
      expect(x.fill, `${a} 讀得到底色`).not.toBe("none");
      expect(x.fill !== y.fill || x.border !== y.border).toBe(true);
    });
  }
  it("三者的外框兩兩不同（顏色之外還有線型或粗細）", () => {
    const borders = names.map((n) => look(n).border);
    expect(new Set(borders).size).toBe(3);
  });
});

describe("產品產線圖的顏色（R6.8、R6.9、R6.10）", () => {
  for (const [mode, m] of Object.entries(MODES)) {
    it(`${mode}：六個變數都有值`, () => {
      expect(Object.keys(m.v).sort()).toEqual(
        ["anomaly", "current", "edge-unwalked", "edge-walked", "unvisited", "visited"].sort(),
      );
    });

    it(`${mode}：框裡的字對底色至少 4.5`, () => {
      for (const k of ["visited", "current", "anomaly"]) expect(ratio(m.onFill, m.v[k]!), k).toBeGreaterThanOrEqual(4.5);
      expect(ratio(m.onUnvisited, m.v.unvisited!)).toBeGreaterThanOrEqual(4.5);
    });

    it(`${mode}：走過、現在、異常的底色各與沒走的灰分得出來，三者互相分得出來`, () => {
      const rows = {
        "走過/沒走": ratio(m.v.visited!, m.v.unvisited!),
        "現在/沒走": ratio(m.v.current!, m.v.unvisited!),
        "異常/沒走": ratio(m.v.anomaly!, m.v.unvisited!),
        "走過/現在": ratio(m.v.visited!, m.v.current!),
        "走過/異常": ratio(m.v.visited!, m.v.anomaly!),
        "現在/異常": ratio(m.v.current!, m.v.anomaly!),
        "走過箭頭/頁面": ratio(m.v["edge-walked"]!, m.page),
        "沒走箭頭/頁面": ratio(m.v["edge-unwalked"]!, m.page),
        "走過箭頭/沒走箭頭": ratio(m.v["edge-walked"]!, m.v["edge-unwalked"]!),
      };
      for (const k of ["走過/沒走", "現在/沒走", "異常/沒走"]) expect(rows[k as keyof typeof rows], k).toBeGreaterThanOrEqual(2);
      expect(rows["走過箭頭/頁面"]).toBeGreaterThanOrEqual(3);
      expect(rows["走過箭頭/沒走箭頭"]).toBeGreaterThanOrEqual(3);
    });
  }
});
