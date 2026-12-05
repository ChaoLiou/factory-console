// 動作紀錄的標示門檻。server 的判斷與畫面上的規則說明讀同一份。

// 一站對一筆任務的失敗輪數大於等於這個數，標「失敗多次」。
export const FAIL_REPEAT_MIN = 2;
// 一輪的 token 或時間大於等於中位數乘這個數，標「偏高」。
export const HIGH_FACTOR = 2;
// 一站對一筆任務的輪數少於這個數，不判斷偏高。
export const HIGH_MIN_ROUNDS = 3;

export interface TraceRuleConstants {
  FAIL_REPEAT_MIN: number;
  HIGH_FACTOR: number;
  HIGH_MIN_ROUNDS: number;
}

const DEFAULTS: TraceRuleConstants = { FAIL_REPEAT_MIN, HIGH_FACTOR, HIGH_MIN_ROUNDS };

// 說明文字由常數組出來，不手寫數字。可傳入別的值，測試用。
export function repeatedFailureRule(c: Partial<TraceRuleConstants> = {}): string {
  const { FAIL_REPEAT_MIN: min } = { ...DEFAULTS, ...c };
  return `失敗多次：同一站對這筆任務的失敗輪數達 ${min} 輪（含）以上。`;
}

export function highRule(c: Partial<TraceRuleConstants> = {}): string {
  const { HIGH_FACTOR: factor, HIGH_MIN_ROUNDS: min } = { ...DEFAULTS, ...c };
  return `偏高：同一站對這筆任務至少有 ${min} 輪時才判斷；token 或時間達同一站所有輪中位數的 ${factor} 倍（含）以上就標。缺的值不計入中位數，也不標。`;
}
