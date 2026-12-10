// 放掉一格的代價。key 是 gates.json 的格 id；沒有 key 的格退回通用一句。
const SPEC_COST = "沒有人看過就開始實作。做錯方向要到證據才看得到，那時候已經實作完了";

export const GATE_COSTS: Record<string, string> = {
  requirements: SPEC_COST,
  design: SPEC_COST,
  tasks: SPEC_COST,
  review: "審查標出的風險不會有人先看",
  verify: "證據的缺口會直接合併並上線。上線站不回滾，壞了要你自己回滾",
};

export const GENERIC_COST = "這一格放掉之後，沒有人先看就往下走";

export const costOf = (id: string): string => GATE_COSTS[id] ?? GENERIC_COST;
