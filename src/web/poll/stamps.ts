// 兩種時間，執行時都是字串，型別上互相不能指派。
// PollStamp：輪詢成功帶回來的 now。重讀的 hook 只收這一種。
// ClockTick：時鐘每秒算出來的 now。只流向顯示與計算。
// 兩個都仍是 string 的子型別，所以傳給 `now: string` 不用改；普通 string 不能指派給任何一個。
declare const pollBrand: unique symbol;
declare const clockBrand: unique symbol;

export type PollStamp = string & { readonly [pollBrand]: true };
export type ClockTick = string & { readonly [clockBrand]: true };

// 只在 usePoll 呼叫。
export const asPollStamp = (s: string): PollStamp => s as PollStamp;
// 只在 useClock 呼叫。
export const asClockTick = (s: string): ClockTick => s as ClockTick;
