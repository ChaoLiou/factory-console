import { UnstyledButton, useMantineColorScheme, type MantineColorScheme } from "@mantine/core";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

const OPTIONS: { value: MantineColorScheme; label: string }[] = [
  { value: "light", label: "亮" },
  { value: "dark", label: "暗" },
  { value: "auto", label: "跟著系統" },
];

const SVG = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, focusable: false } as const;

function Icon({ scheme }: { scheme: MantineColorScheme }): ReactNode {
  if (scheme === "light") {
    return (
      <svg {...SVG}>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
    );
  }
  if (scheme === "dark") {
    return (
      <svg {...SVG}>
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
      </svg>
    );
  }
  return (
    <svg {...SVG}>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </svg>
  );
}

// 亮暗下拉：自己畫的 icon 選單，不用原生下拉控件，不畫字。
// 不用 Mantine 的 Menu：它的 Menu.Item 把 role 固定成 menuitem，傳不進 menuitemradio（設計第 11 節第 1 題）。
// 只寫 localStorage（Providers 的 colorSchemeManager），不送事件。
export function ThemeMenu(): ReactNode {
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const [opened, setOpened] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);

  const close = (): void => {
    setOpened(false);
    button.current?.focus();
  };

  // 開了之後，焦點落在目前選的那一個。
  useEffect(() => {
    if (!opened) return;
    const els = list.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]');
    els?.[Math.max(0, OPTIONS.findIndex((o) => o.value === colorScheme))]?.focus();
    // 只在開的那一刻移焦點。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened]);

  // 點外面收起（焦點不強拉回按鈕：廠主已經點去別的地方）。
  useEffect(() => {
    if (!opened) return;
    const onDown = (e: MouseEvent | TouchEvent): void => {
      if (root.current !== null && !root.current.contains(e.target as Node)) setOpened(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
    };
  }, [opened]);

  const choose = (v: MantineColorScheme): void => {
    setColorScheme(v);
    close();
  };

  const onButtonKey = (e: KeyboardEvent<HTMLButtonElement>): void => {
    // Enter／Space 自己處理並擋掉預設，瀏覽器就不會再補一次 click。
    if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setOpened(true);
    }
  };

  const onListKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    const els = [...(list.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])];
    const at = els.indexOf(document.activeElement as HTMLElement);
    const go = (i: number): void => {
      e.preventDefault();
      els[(i + els.length) % els.length]?.focus();
    };
    if (e.key === "ArrowDown") go(at + 1);
    else if (e.key === "ArrowUp") go(at - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(els.length - 1);
    else if ((e.key === "Enter" || e.key === " ") && at >= 0) {
      e.preventDefault();
      choose(OPTIONS[at]!.value);
    } else if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "Tab") setOpened(false);
  };

  return (
    <div className="theme-menu" ref={root}>
      <UnstyledButton
        ref={button}
        type="button"
        className="theme-menu-button"
        aria-label="色彩"
        aria-haspopup="menu"
        aria-expanded={opened}
        data-icon={colorScheme}
        onClick={() => setOpened((o) => !o)}
        onKeyDown={onButtonKey}
      >
        <Icon scheme={colorScheme} />
      </UnstyledButton>
      {opened ? (
        <div className="theme-menu-list" role="menu" aria-label="色彩" ref={list} onKeyDown={onListKey}>
          {OPTIONS.map((o) => (
            <UnstyledButton
              key={o.value}
              type="button"
              className="theme-menu-item"
              role="menuitemradio"
              aria-checked={colorScheme === o.value}
              aria-label={o.label}
              tabIndex={-1}
              onClick={() => choose(o.value)}
            >
              <Icon scheme={o.value} />
            </UnstyledButton>
          ))}
        </div>
      ) : null}
    </div>
  );
}
