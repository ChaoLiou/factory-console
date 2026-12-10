// 剩這個數字以下算「不多」。額度橫幅的門檻，伺服端與前端共用這一個數字。
export const LOW_QUOTA = 500;

// GitHub 回應標頭給的額度。reset 是 ISO 字串。
export interface RateInfo {
  remaining: number;
  reset: string;
}
