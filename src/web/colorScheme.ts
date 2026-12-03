import type { MantineColorScheme, MantineColorSchemeManager } from "@mantine/core";

// 色彩偏好：瀏覽器 localStorage 裡只有這一個 key，值只有三種之一。不存憑證。
export const COLOR_SCHEME_KEY = "console-color-scheme";

export function isColorScheme(v: unknown): v is MantineColorScheme {
  return v === "light" || v === "dark" || v === "auto";
}

// 讀：沒有值、不合法、localStorage 不能用，一律回預設，不報錯。
// 寫：只在切換時呼叫。寫不進去就略過，這一次照選擇套用。
// 不呼叫 server，不送 GitHub 事件。
export function colorSchemeManager(): MantineColorSchemeManager {
  let onStorage: ((e: StorageEvent) => void) | undefined;
  return {
    get: (defaultValue) => {
      try {
        const v = window.localStorage.getItem(COLOR_SCHEME_KEY);
        return isColorScheme(v) ? v : defaultValue;
      } catch {
        return defaultValue;
      }
    },
    set: (value) => {
      if (!isColorScheme(value)) return;
      try {
        window.localStorage.setItem(COLOR_SCHEME_KEY, value);
      } catch {
        // 被關掉或滿了：不記住，不報錯。
      }
    },
    subscribe: (onUpdate) => {
      onStorage = (e) => {
        if (e.key === COLOR_SCHEME_KEY && isColorScheme(e.newValue)) onUpdate(e.newValue);
      };
      window.addEventListener("storage", onStorage);
    },
    unsubscribe: () => {
      if (onStorage) window.removeEventListener("storage", onStorage);
    },
    clear: () => {
      try {
        window.localStorage.removeItem(COLOR_SCHEME_KEY);
      } catch {
        // 同上。
      }
    },
  };
}
