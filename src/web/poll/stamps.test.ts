import { describe, expect, it } from "vitest";
import { useStationRuns } from "../standing/useStationRuns.ts";
import { useClock } from "./clock.ts";
import { asClockTick, asPollStamp, type ClockTick, type PollStamp } from "./stamps.ts";
import { usePoll } from "./usePoll.ts";

// 型別測試：重點在 tsc --noEmit。下面的函式永遠不執行，只要型別檢查過。
// 型別規則被拿掉時，@ts-expect-error 會變成「未使用」而讓 tsc 失敗。
function typeChecks(): void {
  const poll = usePoll({ active: true, info: null });
  const clock = useClock(null, true, 1);

  // 各 hook 回的型別（1.2）
  const stamp: PollStamp | null = poll.lastOk;
  const tick: ClockTick = clock;

  // 重讀的 hook 收 PollStamp（1.3）
  useStationRuns(stamp);
  // @ts-expect-error ClockTick 不能傳給重讀的 hook（1.4）
  useStationRuns(tick);

  // 互相不能指派
  // @ts-expect-error PollStamp 不能指派給 ClockTick
  const bad: ClockTick = asPollStamp("x");
  // @ts-expect-error ClockTick 不能指派給 PollStamp
  const bad2: PollStamp = asClockTick("x");
  // @ts-expect-error 普通 string 不能指派給 PollStamp
  const bad3: PollStamp = "x" as string;

  // 都能指派給 string（1.6）
  const s1: string = asPollStamp("x");
  const s2: string = asClockTick("x");
  void [bad, bad2, bad3, s1, s2];
}

describe("PollStamp 與 ClockTick", () => {
  it("執行時就是字串", () => {
    expect(typeof typeChecks).toBe("function");
    expect(asPollStamp("a")).toBe("a");
    expect(asClockTick("b")).toBe("b");
  });
});
