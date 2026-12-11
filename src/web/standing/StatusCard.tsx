import { Code, Group, Text, Tooltip, UnstyledButton } from "@mantine/core";
import { useReducedMotion } from "@mantine/hooks";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { HelpButton } from "../help/HelpButton.tsx";
import { HELP_RETURN_ATTR } from "../help/HelpProvider.tsx";
import { Icon } from "../icons/Icon.tsx";
import { SeverityMajor, Warn } from "../icons/index.ts";
import { OfParent, ofNote, useSubtask } from "../relations/SubtaskContext.tsx";
import { HANDLING_NAME, HandlingNote } from "../state/AutoMark.tsx";
import { StateIcon } from "../state/StateIcon.tsx";
import type { Card, CellKey } from "./cells.ts";
import { useCarousel } from "./useCarousel.ts";

// 一張卡：上段（標籤、數字、圖示）、分隔線、下段（一次一筆）。
// 上段與卡的空白處不是連結；只有下段那一行是 <a href>，點了只改 hash，不送請求。
// 換筆只改這裡的 React state，不呼叫任何 API。

// 問號讀的區塊名，與 CONTEXT.md 區塊說明的條目一一對上。
// block 要寫成字面字串，覆蓋測試靠掃字面值。
function help(key: CellKey): ReactNode {
  switch (key) {
    case "waiting":
      return <HelpButton block="待決定卡" />;
    case "major":
      return <HelpButton block="重大卡" />;
    case "running":
      return <HelpButton block="進行中卡" />;
    case "queued":
      return <HelpButton block="待派工卡" />;
    case "anomaly":
      return <HelpButton block="異常卡" />;
  }
}

function glyph(key: CellKey): ReactNode {
  switch (key) {
    case "waiting":
    case "running":
    case "queued":
      return <StateIcon state={key} compact />;
    case "major":
      return <Icon of={SeverityMajor} label="重大" />;
    case "anomaly":
      return <Icon of={Warn} label="異常" />;
  }
}

function Empty({ card }: { card: Card }): ReactNode {
  // 讀取失敗不畫成空狀態：failed 先判，即使讀得到的筆數是 0。
  if (card.failed) return <Text fz={13} c="red.6">讀取失敗</Text>;
  if (card.count === 0) return <Text fz={13} c="dimmed">沒有</Text>;
  return <Text fz={13} c="dimmed">沒有可顯示的時間</Text>;
}

export function StatusCard({ card, lessSpecs = false }: { card: Card; lessSpecs?: boolean }): ReactNode {
  const reduced = useReducedMotion();
  const numbers = card.items.map((i) => i.number);
  const { index, pause, resume, next } = useCarousel(numbers, reduced);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  useEffect(() => {
    if (hover || focus) pause();
    else resume();
  }, [hover, focus, pause, resume]);

  // 第一次畫出來不滑，換筆才滑。
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
  }, []);

  const item = card.items[index];
  // hook 不能放在條件裡：沒有這一筆時用空的編號與標題，of 是 null。
  const sub = useSubtask({ number: item?.number ?? 0, title: item?.title ?? "" });
  const total = card.items.length;
  const alert = card.items.some((i) => i.alert);
  const faded = card.count === 0 && card.blocked === 0 && !card.blockedPending;
  const cls = ["status-card", `is-${card.key}`, faded ? "is-zero" : ""].filter(Boolean).join(" ");

  return (
    <div
      data-cell={card.key}
      className={cls}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={(e) => {
        // 關掉說明時程式送回問號的焦點，不算使用者把焦點移進卡。
        if (e.target instanceof Element && e.target.hasAttribute(HELP_RETURN_ATTR)) return;
        setFocus(true);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocus(false);
      }}
    >
      <div className="status-top">
        <div>
          <div className="status-head">
            <Text fz="xs" fw={500} c="dimmed">
              {card.label}
            </Text>
            {card.key === "waiting" && lessSpecs ? <span className="count-warn">可能少算</span> : null}
            {help(card.key)}
          </div>
          <Group gap={4} align="baseline" wrap={card.key === "queued" ? "wrap" : "nowrap"}>
            <Text fz={24} fw={700} className="num-tabular" c={alert ? "red.6" : undefined} data-count="">
              {card.count}
            </Text>
            {card.max === null ? null : (
              <Text fz="xs" c="dimmed" className="num-tabular" data-max="">
                /{card.max}
              </Text>
            )}
            <Text fz="xs" c="dimmed">
              筆
            </Text>
            {card.key !== "queued" ? null : card.blockedPending ? (
              <Text fz="xs" c="dimmed" data-blocked-pending="">
                ・關係還沒讀
              </Text>
            ) : card.blocked > 0 ? (
              <Text fz="xs" c="dimmed" data-blocked="">
                ・在等{" "}
                <span className="num-tabular">{card.blocked}</span>
              </Text>
            ) : null}
          </Group>
          {card.handling === undefined ? null : (
            <div className="status-handling" data-handling="">
              {HANDLING_NAME.owner} <span className="num-tabular" data-owner="">{card.handling.owner}</span>
              ・{HANDLING_NAME.parked} <span className="num-tabular" data-parked="">{card.handling.parked}</span>
              ・{HANDLING_NAME.auto} <span className="num-tabular" data-auto="">{card.handling.auto}</span>
            </div>
          )}
        </div>
        <span className="status-icon">{glyph(card.key)}</span>
      </div>
      <hr className="status-divider" />
      {item === undefined ? (
        <div className="status-lower" data-empty="">
          <Empty card={card} />
        </div>
      ) : (
        <div className="status-lower" role="group" aria-label={`第 ${index + 1} 筆，共 ${total} 筆`}>
          <a
            key={item.number}
            className={mounted.current ? "status-item is-enter" : "status-item"}
            href={item.href}
          >
            <span className={item.alert ? "status-pill is-alert" : "status-pill"}>{item.pill}</span>
            <Code fz="xs" className="status-no">
              #{item.number}
            </Code>
            {sub.of === null ? null : <OfParent of={sub.of} link={false} />}
            {item.title === null ? null : (
              <Tooltip label={sub.of === null ? item.title : `${item.title}（${ofNote(sub.of)}）`} multiline maw={360}>
                <Text span truncate="end" fz={13} className="status-title">
                  {sub.shown}
                </Text>
              </Tooltip>
            )}
            {item.auto === true ? <HandlingNote handling="auto" label={HANDLING_NAME.auto} /> : null}
          </a>
          {total >= 2 ? (
            reduced ? (
              <>
                <UnstyledButton type="button" className="status-pos" aria-label="換下一筆" onClick={next}>
                  {index + 1}/{total}
                </UnstyledButton>
                <UnstyledButton type="button" className="status-next" aria-label="換下一筆" onClick={next}>
                  ›
                </UnstyledButton>
              </>
            ) : (
              <span className="status-pos">
                {index + 1}/{total}
              </span>
            )
          ) : null}
        </div>
      )}
    </div>
  );
}
