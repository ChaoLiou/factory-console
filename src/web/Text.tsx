import type { ReactNode } from "react";
import Markdown from "react-markdown";

// 任務內文、留言、風險說明、證據都經這裡畫。
// react-markdown 只轉排版，不開原始 HTML，所以 <script> 不會進 DOM。
// 圖片與錄影的位址一律改寫成 /api/pulls/:number/evidence/*，其他外部圖片不載入。

const EVIDENCE_PREFIX = (pull: number): string => `/api/pulls/${pull}/evidence/`;

function safeRest(rest: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(rest);
  } catch {
    return null;
  }
  if (decoded === "" || decoded.includes("\\") || decoded.includes("\0")) return null;
  if (decoded.split("/").some((s) => s === ".." || s === "" || s === ".")) return null;
  return rest;
}

// 回改寫後的證據位址。不是證據、或不安全，回 null（不載入）。
export function rewriteEvidenceSrc(src: string, pull: number | undefined): string | null {
  if (pull === undefined) return null;
  const prefix = EVIDENCE_PREFIX(pull);
  if (src.startsWith(prefix)) {
    const rest = safeRest(src.slice(prefix.length));
    return rest === null ? null : prefix + rest;
  }
  // 有協定、有網域（//host）、或以 / 開頭的別的路徑，都不是證據檔名。
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(src) || src.startsWith("/")) return null;
  const rest = safeRest(src.replace(/^\.\//, ""));
  return rest === null ? null : prefix + rest;
}

const VIDEO = /\.(webm|mp4)$/i;

export function Text({ children, pull }: { children: string; pull?: number }): ReactNode {
  return (
    <div className="text">
      <Markdown
        components={{
          img: ({ src, alt }) => {
            const url = typeof src === "string" ? rewriteEvidenceSrc(src, pull) : null;
            if (url === null) return <span className="blocked-img">［圖片未載入：{alt ?? ""}］</span>;
            if (VIDEO.test(url)) return <video src={url} controls />;
            return <img src={url} alt={alt ?? ""} />;
          },
          a: ({ href, children: kids }) => {
            const url = typeof href === "string" ? href : "";
            const internal = url.startsWith("/api/pulls/");
            return (
              <a href={url} rel="noreferrer noopener" {...(internal ? {} : { target: "_blank" })}>
                {kids}
              </a>
            );
          },
        }}
      >
        {children}
      </Markdown>
    </div>
  );
}
