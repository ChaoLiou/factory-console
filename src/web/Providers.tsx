import { MantineProvider } from "@mantine/core";
import { useMemo, type ReactNode } from "react";
import { colorSchemeManager } from "./colorScheme.ts";
import { HelpProvider } from "./help/HelpProvider.tsx";
import { theme } from "./theme.ts";

// 預設 CSP 是 default-src 'self'，不准執行時插 <style>。
// Mantine 在執行時插 <style> 的兩處（CSS 變數、全域 class）在這裡關掉，
// 變數與 class 由建置時匯入的 @mantine/core/styles.css 提供。
// 色彩偏好由 colorSchemeManager 讀寫，預設 auto（跟著系統）。
export function Providers(props: {
  children: ReactNode;
  forceColorScheme?: "light" | "dark";
}): ReactNode {
  const manager = useMemo(() => colorSchemeManager(), []);
  return (
    <MantineProvider
      theme={theme}
      colorSchemeManager={manager}
      defaultColorScheme="auto"
      withCssVariables={false}
      withGlobalClasses={false}
      forceColorScheme={props.forceColorScheme}
    >
      <HelpProvider>{props.children}</HelpProvider>
    </MantineProvider>
  );
}
