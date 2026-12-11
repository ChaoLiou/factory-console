// 一次 /api/poll 打 GitHub 的預算。數字只定義在這裡，測試與文件引用這裡。
// 規格：specs/github-budget/design.md 6.3。

// 暖的一次（memo 已暖、資料不放開著的 PR）：repo、tree、branches、issues 一頁、pulls 一頁。
export const WARM_POLL_BUDGET = 6;

// 一頁最多 100 筆（github.ts 的 PER_PAGE）。沒有資料也要讀一頁。
const PER_PAGE = 100;
const pages = (n: number): number => Math.max(1, Math.ceil(n / PER_PAGE));

export interface PollFixtureSize {
  issues: number;
  pulls: number;
  specBlobs: number;
}

// 冷的一次（新的 createMemo()）。照 github.ts 現況：
//   規格：repo 1 + tree 1 + 每個檔案內容 1 + branches 1（overlaySpecBranches，沒有 spec 分支就只讀清單）
//   任務：issues 頁數 + 每筆任務時間線 1 頁
//   PR：pulls 頁數 + 每個 PR 4 次（reviews、comments、check-runs、status）
export function coldPollBudget(fixture: PollFixtureSize): number {
  const specs = 1 + 1 + fixture.specBlobs + 1;
  const tasks = pages(fixture.issues) + fixture.issues;
  const pulls = pages(fixture.pulls) + 4 * fixture.pulls;
  return specs + tasks + pulls;
}

// 暖的一次，資料裡有開著的 PR：開著的 PR 的細節不進 memo，每次重讀那 4 次。
// 底數用實測校正：暖的平常次數是 5（repo、tree、branches、issues、pulls），不是設計寫的 4。
const WARM_BASE = 5;
export function warmPollBudgetWithOpen(openPulls: number): number {
  return WARM_BASE + 4 * openPulls;
}

// 暖的一次，上限隨 issues 筆數：WARM_POLL_BUDGET 是照 issues 一頁算的，超過 100 筆的第 2 頁起每頁多一次。
// 356 筆是 4 頁，5 + 3 = 8。沒有開著的 PR 的情況。
export function warmPollBudgetForIssues(issues: number): number {
  return WARM_BASE + pages(issues) - 1;
}

export interface OverBudget {
  count: number;
  budget: number;
  paths: string[];
}

// calls 是每次 request(route) 記下的 route。沒超標回 null；超標回打了幾次、預算幾次、每條 route 各幾次。
export function overPollBudget(calls: string[], budget: number): OverBudget | null {
  if (calls.length <= budget) return null;
  const counts = new Map<string, number>();
  for (const c of calls) counts.set(c, (counts.get(c) ?? 0) + 1);
  const paths = [...counts].map(([route, n]) => `${route} × ${n}`);
  return { count: calls.length, budget, paths };
}
