// 一筆任務實際生效的五格與來源。算法在 src/shared/，前後端同一份，這裡只是 server 端的入口。
export { effective, isLoosening, releasedGates, REVIEW_GATE } from "../../shared/effective.ts";
