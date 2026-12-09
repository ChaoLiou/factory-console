import type { ReactNode } from "react";
import { Heading } from "../heading/Heading.tsx";
import { Icon } from "../icons/Icon.tsx";
import { Warn } from "../icons/index.ts";
import { staleText } from "./UpdatedAt.tsx";
import type { Stale } from "./usePoll.ts";

// 重讀失敗時頁面上方的橫幅。原因當文字放，不轉成 HTML。
export function StaleBanner({ stale }: { stale: Stale | null }): ReactNode {
  if (stale === null) return null;
  return (
    <div className="stale-banner" role="region" aria-label="重讀失敗">
      <Heading title="重讀" sub={
          <>
            <Icon of={Warn} /> {staleText(stale.at)}
          </>
        } help="重讀" order={3} />
      <p className="stale-reason">{stale.reason}</p>
    </div>
  );
}
