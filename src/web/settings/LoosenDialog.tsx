import { Button, List } from "@mantine/core";
import { useEffect, type ReactNode } from "react";
import { costOf } from "./costs.ts";

export interface ReleasedGate {
  id: string;
  name: string;
}

// 改鬆的嚴重性提醒。只列被放掉的格。「我了解」才送出；取消與 Esc 不送出。
export function LoosenDialog(props: {
  released: ReleasedGate[];
  alwaysStop: string[];
  onConfirm: () => void;
  onCancel: () => void;
}): ReactNode {
  const { onCancel } = props;
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    <div className="loosen-backdrop">
      <div className="loosen-dialog" role="alertdialog" aria-modal="true" aria-label="放掉關卡之前先看">
        <p className="loosen-title">你要放掉這幾格：</p>
        <List className="loosen-list">
          {props.released.map((g) => (
            <List.Item key={g.id} data-gate={g.id}>
              <strong>{g.name}</strong>：{costOf(g.id)}
            </List.Item>
          ))}
        </List>
        {props.alwaysStop.length > 0 ? (
          <p className="loosen-always">照樣停的：{props.alwaysStop.join("、")}</p>
        ) : null}
        <div className="loosen-actions">
          <Button variant="default" onClick={props.onCancel}>取消</Button>
          <Button onClick={props.onConfirm}>我了解</Button>
        </div>
      </div>
    </div>
  );
}
