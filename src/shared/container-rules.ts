// 容器那一塊的常數。server 與畫面讀同一份。

// 每個容器最多回幾行 log。
export const CONTAINER_LOG_LINES = 200;
// 至少一個容器進行中時，多久再讀一次（毫秒）。
export const CONTAINER_POLL_MS = 3000;
// 沒有進行中的容器時，多久再列一次容器（毫秒）。
export const CONTAINER_LIST_POLL_MS = 10000;

// 狀態文字。畫面與 server 的說明共用。
export const CONTAINER_STATE_TEXT = {
  running: "進行中",
  failed: "失敗",
} as const;
