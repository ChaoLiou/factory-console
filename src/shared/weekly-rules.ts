// 每週結論的門檻。只有這一個檔案寫數字。伺服器 import，前端不 import 數字。
export const WINDOW_DAYS = 7;
export const COVER_MIN_DAYS = 3; // 第一題：派工紀錄本週至少涵蓋幾天
export const DONE_MIN_TASKS = 5; // 第二題：兩週各至少幾筆做完的任務
export const ROUNDS_MIN = 20; // 第三題：本週至少幾輪
export const STOP_SHARE_PCT = 5; // Claude、GitHub：占有事做的時間達這個算擋住
export const CPU_WAIT_SHARE_PCT = 20; // CPU：暫定，之後可以調
export const CHANGE_PCT = 10; // 第二題：變化超過這個才算
export const ROW_GAP_MAX_MS = 10 * 60_000; // 派工紀錄一列代表的時間最長算幾分鐘
export const SEGMENT_GAP_MAX_MS = ROW_GAP_MAX_MS; // 合併時段時，相隔超過就拆開
export const WINDOW_BUCKET_MS = 10 * 60_000; // 窗口結束時間取到幾分鐘
export const REDO_STATIONS = ["實作", "審查", "驗證"] as const;

export const REASON_TEXT: Record<"usage-limit" | "github-quota" | "cpu", string> = {
  "usage-limit": "撞到用量上限",
  "github-quota": "GitHub 額度低而停派",
  cpu: "有工作在等 CPU",
};
