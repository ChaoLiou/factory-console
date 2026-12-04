import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

// 測試掛上去的元件都要卸載。不卸載，Mantine 的計時器會在測試環境拆掉之後才觸發，
// 碰到不存在的 document 或 window，vitest 回報 unhandled error（#55）。

let roots: Root[] = [];
const pending = new Set<number>();
let real: { set: typeof window.setTimeout; clear: typeof window.clearTimeout } | null = null;

function watchTimers(): void {
  if (real) return;
  real = { set: window.setTimeout, clear: window.clearTimeout };
  const { set, clear } = real;
  window.setTimeout = ((fn: (...a: unknown[]) => void, ms?: number, ...args: unknown[]) => {
    const id: number = set(() => {
      pending.delete(id);
      if (typeof fn === "function") fn(...args);
    }, ms);
    pending.add(id);
    return id;
  }) as typeof window.setTimeout;
  window.clearTimeout = ((id?: number) => {
    if (id !== undefined) pending.delete(id);
    clear(id);
  }) as typeof window.clearTimeout;
}

// 代替 createRoot：記下這個 root，並開始記錄計時器。
export function createTestRoot(host: Element): Root {
  watchTimers();
  const root = createRoot(host);
  roots.push(root);
  return root;
}

// 放在 afterEach：卸載這一條測試掛上的元件，回傳還沒觸發也沒清掉的計時器數。
export function cleanupTestRoots(): number {
  act(() => {
    for (const r of roots) r.unmount();
  });
  roots = [];
  if (real) {
    window.setTimeout = real.set;
    window.clearTimeout = real.clear;
    real = null;
  }
  const left = pending.size;
  for (const id of pending) window.clearTimeout(id);
  pending.clear();
  return left;
}
