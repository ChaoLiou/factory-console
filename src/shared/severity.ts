// 等級：影響範圍與可復原性的交叉，四級。server 與前端共用。
// 控制台不判等級，只從任務上的 fac-sev-* 標籤讀。名字與標籤改只改這一張表。

export type SeverityLevel = "normal" | "notice" | "important" | "major";

export interface SeverityView {
  // null：還沒分級，含沒有標籤與互相矛盾。
  level: SeverityLevel | null;
  // 任務上屬於這四個的標籤，原樣。矛盾時畫面用它列出來。
  labels: string[];
  // labels 有兩個以上。
  conflict: boolean;
}

export interface SeverityInfo {
  name: string;
  label: string;
  scope: "小範圍" | "大範圍";
  reversibility: "好撤銷" | "難撤銷";
}

export const SEVERITY: Record<SeverityLevel, SeverityInfo> = {
  normal: { name: "一般", label: "fac-sev-normal", scope: "小範圍", reversibility: "好撤銷" },
  notice: { name: "留意", label: "fac-sev-notice", scope: "大範圍", reversibility: "好撤銷" },
  important: { name: "重要", label: "fac-sev-important", scope: "小範圍", reversibility: "難撤銷" },
  major: { name: "重大", label: "fac-sev-major", scope: "大範圍", reversibility: "難撤銷" },
};

// 由低到高。
export const SEVERITY_LEVELS: SeverityLevel[] = ["normal", "notice", "important", "major"];
export const SEVERITY_LABELS: string[] = SEVERITY_LEVELS.map((l) => SEVERITY[l].label);

const LEVEL_BY_LABEL = new Map<string, SeverityLevel>(SEVERITY_LEVELS.map((l) => [SEVERITY[l].label, l]));

// 只吃標籤。只認表上四個名字，打錯的不猜。
export function deriveSeverity(labels: readonly string[]): SeverityView {
  const mine = labels.filter((l) => LEVEL_BY_LABEL.has(l));
  if (mine.length === 0) return { level: null, labels: [], conflict: false };
  if (mine.length === 1) return { level: LEVEL_BY_LABEL.get(mine[0] as string) ?? null, labels: mine, conflict: false };
  return { level: null, labels: mine, conflict: true };
}

const RANK: Record<SeverityLevel, number> = { major: 0, important: 1, notice: 2, normal: 3 };

// 負數表示 a 排前面。null 最後；同級回 0，由呼叫的人接著比。
export function compareSeverity(a: SeverityView, b: SeverityView): number {
  const ra = a.level === null ? 4 : RANK[a.level];
  const rb = b.level === null ? 4 : RANK[b.level];
  return ra - rb;
}
