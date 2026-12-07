import { UnstyledButton } from "@mantine/core";
import { useEffect, useState, type ReactNode } from "react";

export interface JumpItem {
  id: string;
  label: string;
}

// 頁內跳轉。路由放在 hash 裡，`<a href="#...">` 會讓 parseRoute 把頁換成首頁，
// 所以這裡是 button，點了 scrollIntoView，不碰 hash。
// 第一次畫（含 server 端渲染）全部畫出來；掛上之後把頁面上找不到 id 的拿掉。
export function JumpBar({ items }: { items: JumpItem[] }): ReactNode {
  const [missing, setMissing] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    setMissing(new Set(items.filter((i) => document.getElementById(i.id) === null).map((i) => i.id)));
  }, [items]);
  const shown = items.filter((i) => !missing.has(i.id));
  if (shown.length === 0) return null;
  return (
    <nav className="jump-bar" aria-label="頁內跳轉">
      {shown.map((i) => (
        <UnstyledButton
          key={i.id}
          type="button"
          className="jump-button"
          data-jump={i.id}
          onClick={() => document.getElementById(i.id)?.scrollIntoView({ behavior: "smooth", block: "start" })}
        >
          {i.label}
        </UnstyledButton>
      ))}
    </nav>
  );
}
