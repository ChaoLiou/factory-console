import { createContext, useContext, type ReactNode } from "react";
import type { VersionState } from "./useVersion.ts";

const EMPTY: VersionState = { loaded: null, current: null };
const Ctx = createContext<VersionState>(EMPTY);

// App.tsx 讀一次版本，頂端與手機版共用，不各打一次。
export function VersionProvider({ value, children }: { value: VersionState; children: ReactNode }): ReactNode {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useVersionContext(): VersionState {
  return useContext(Ctx);
}
