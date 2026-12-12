// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { VersionInfo } from "../../shared/model.ts";
import { fetchVersion, versionUrl } from "./api.ts";
import { hasNewVersion, useVersion, type VersionState } from "./useVersion.ts";
import { versionLabel } from "./versionLabel.ts";

const v = (c: string): VersionInfo => ({ commit: c.repeat(40), merged_at: "2026-12-10T08:05:00Z", url: "u" });
const NONE: VersionInfo = { commit: null };

describe("versionLabel", () => {
  it("輸出 MM-DD HH:mm（本地時區，與 formatClock 同一套規則）", () => {
    expect(versionLabel("2026-12-10T08:05:59.000Z")).toBe("12-10 08:05");
    expect(versionLabel("2026-01-02T23:59:00+08:00")).toBe("01-02 15:59");
  });
  it("讀不懂就原樣回", () => {
    expect(versionLabel("nope")).toBe("nope");
  });
});

describe("hasNewVersion", () => {
  it("commit 不同才判新版本", () => {
    expect(hasNewVersion({ loaded: v("1"), current: v("2") })).toBe(true);
    expect(hasNewVersion({ loaded: v("1"), current: v("1") })).toBe(false);
  });
  it("任一邊 commit 是 null 或沒讀到，不判新版本", () => {
    expect(hasNewVersion({ loaded: NONE, current: v("2") })).toBe(false);
    expect(hasNewVersion({ loaded: v("1"), current: NONE })).toBe(false);
    expect(hasNewVersion({ loaded: null, current: null })).toBe(false);
  });
});

describe("versionUrl", () => {
  it("只放行 none 與 newer", () => {
    expect(versionUrl("?seed-version=newer")).toBe("/api/version?seed-version=newer");
    expect(versionUrl("?seed-version=none")).toBe("/api/version?seed-version=none");
    expect(versionUrl("?seed-version=evil")).toBe("/api/version");
    expect(versionUrl("")).toBe("/api/version");
  });
});

describe("fetchVersion", () => {
  const res = (body: unknown, ok = true) => (async () => ({ ok, json: async () => body }) as Response) as typeof fetch;
  it("讀得到回內容", async () => {
    expect(await fetchVersion({ fetch: res(v("1")), search: "" })).toEqual(v("1"));
    expect(await fetchVersion({ fetch: res(NONE), search: "" })).toEqual(NONE);
  });
  it("失敗、讀不懂回 null", async () => {
    expect(await fetchVersion({ fetch: res(v("1"), false), search: "" })).toBeNull();
    expect(await fetchVersion({ fetch: res({ x: 1 }), search: "" })).toBeNull();
    expect(await fetchVersion({ fetch: (async () => Promise.reject(new Error("x"))) as typeof fetch, search: "" })).toBeNull();
  });
});

describe("useVersion", () => {
  beforeAll(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  });
  let root: Root | undefined;
  afterEach(() => {
    act(() => root?.unmount());
    root = undefined;
  });

  function mount(replies: (VersionInfo | null)[]) {
    let state: VersionState = { loaded: null, current: null };
    let i = 0;
    const fetcher = (async () => replies[Math.min(i++, replies.length - 1)] ?? null) as typeof fetchVersion;
    function Probe({ tick }: { tick: number }) {
      state = useVersion(true, tick, fetcher);
      return null;
    }
    const el = document.createElement("div");
    root = createRoot(el);
    const render = async (tick: number) => {
      await act(async () => {
        root?.render(<Probe tick={tick} />);
      });
    };
    return { render, get: () => state };
  }

  it("loaded 只在第一次讀到時設，之後不變；current 跟著最新", async () => {
    const m = mount([v("1"), v("2")]);
    await m.render(0);
    expect(m.get().loaded?.commit).toBe("1".repeat(40));
    await m.render(1);
    expect(m.get().loaded?.commit).toBe("1".repeat(40));
    expect(m.get().current?.commit).toBe("2".repeat(40));
    expect(hasNewVersion(m.get())).toBe(true);
  });

  it("讀失敗不動上一次的結果", async () => {
    const m = mount([v("1"), null]);
    await m.render(0);
    await m.render(1);
    expect(m.get().current?.commit).toBe("1".repeat(40));
  });

  it("第一次讀到 commit: null 也算 loaded，之後讀到版本不判新版本", async () => {
    const m = mount([NONE, v("2")]);
    await m.render(0);
    await m.render(1);
    expect(m.get().loaded).toEqual(NONE);
    expect(hasNewVersion(m.get())).toBe(false);
  });
});
