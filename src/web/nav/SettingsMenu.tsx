import { UnstyledButton } from "@mantine/core";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Settings } from "../icons/index.ts";
import { Icon } from "../icons/Icon.tsx";
import { SettingsContent } from "../settings/SettingsContent.tsx";
import { ThemeSwitch } from "./ThemeSwitch.tsx";

// 設定按鈕與浮層。浮層是一個列的清單（`.settings-row`）：「色彩」一列、「工廠」一列。
// 之後加列只要多放一個 `.settings-row`，不必改外框。「工廠」那一列才送事件（儲存設定）。
export function SettingsMenu(): ReactNode {
  const [opened, setOpened] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  // 開了之後，焦點落在目前選的那個選項。
  useEffect(() => {
    if (!opened) return;
    root.current?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')?.focus();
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

  const onKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key === "Escape" && opened) {
      e.preventDefault();
      setOpened(false);
      button.current?.focus();
    }
  };

  return (
    <div className="settings-menu" ref={root} onKeyDown={onKey}>
      <UnstyledButton
        ref={button}
        type="button"
        className="settings-button round-btn"
        aria-label="設定"
        aria-haspopup="dialog"
        aria-expanded={opened}
        onClick={() => setOpened((o) => !o)}
      >
        <Icon of={Settings} size={18} />
      </UnstyledButton>
      {opened ? (
        <div className="settings-popover" role="dialog" aria-label="設定">
          <div className="settings-list" role="list">
            <div className="settings-row" role="listitem">
              <span className="settings-row-label">色彩</span>
              <ThemeSwitch />
            </div>
            <div className="settings-row settings-row-block" role="listitem">
              <span className="settings-row-label">工廠</span>
              <SettingsContent />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
