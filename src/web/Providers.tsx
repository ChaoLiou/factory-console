import { MantineProvider } from "@mantine/core";
import type { ReactNode } from "react";

// 預設 CSP 是 default-src 'self'，不准執行時插 <style>。
// Mantine 在執行時插 <style> 的兩處（CSS 變數、全域 class）在這裡關掉，
// 變數與 class 由建置時匯入的 @mantine/core/styles.css 提供。
export function Providers(props: {
  children: ReactNode;
  forceColorScheme?: "light" | "dark";
}): ReactNode {
  return (
    <MantineProvider
      withCssVariables={false}
      withGlobalClasses={false}
      forceColorScheme={props.forceColorScheme}
    >
      {props.children}
    </MantineProvider>
  );
}
