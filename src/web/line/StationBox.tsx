import { UnstyledButton } from "@mantine/core";
import type { ReactNode } from "react";
import type { BoxLook } from "./graph.ts";

// 一站的框。可聚焦的按鈕。點擊與鍵盤（Enter、空白鍵）由按鈕自己處理，不靠 React Flow 的選取。
// 異常加虛線外框、現在加粗外框，所以不只靠顏色分。
export function StationBox(props: {
  station: string;
  look: BoxLook;
  selected: boolean;
  onToggle: () => void;
}): ReactNode {
  return (
    <UnstyledButton
      className={`station ${props.look} nodrag nopan`}
      data-station={props.station}
      aria-pressed={props.selected}
      onClick={props.onToggle}
    >
      {props.station}
    </UnstyledButton>
  );
}

// 停靠點與表外標籤的框。不能點，所以不是按鈕。
export function StopBox(props: { id: string; look: BoxLook }): ReactNode {
  return (
    <div className={`stop ${props.look}`} data-stop={props.id}>
      {props.id}
    </div>
  );
}
