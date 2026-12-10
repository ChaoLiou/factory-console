import type { MouseEvent, ReactNode } from "react";

const TASK_HREF = /^#\/task\/(\d+)$/;

// 手機頁沒有任務詳細頁。裡面桌面元件的 `#/task/<n>` 連結，在外層攔下來，
// 改在新分頁開 GitHub 上那一筆。桌面元件的檔案不動。
// 連到桌面已完成頁的 `#/done` 改去手機的已完成頁。
export function GithubLinks({ repo, children }: { repo: string; children: ReactNode }): ReactNode {
  const onClick = (e: MouseEvent<HTMLDivElement>): void => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element).closest("a");
    if (a === null) return;
    const href = a.getAttribute("href") ?? "";
    if (href === "#/done") {
      e.preventDefault();
      window.location.hash = "#/m/done";
      return;
    }
    const m = TASK_HREF.exec(href);
    if (m === null) return;
    e.preventDefault();
    if (repo === "") return;
    window.open(`https://github.com/${repo}/issues/${m[1]}`, "_blank", "noopener,noreferrer");
  };
  return (
    <div className="m-github-links" onClick={onClick}>
      {children}
    </div>
  );
}
