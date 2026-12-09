import { UnstyledButton } from "@mantine/core";
import { type ReactNode, useState } from "react";
import type { Station, Task } from "../../shared/model.ts";

// 待裁決的任務依來源站分組：開著、在待裁決框、來源是一個站的。
// 「來源不明」不屬於任何一站，不在這裡。每一組依編號排。
export function stoppedHere(tasks: Task[]): Map<Station, Task[]> {
  const out = new Map<Station, Task[]>();
  for (const t of tasks) {
    const from = t.place?.stopped_from;
    if (t.state !== "open" || t.place?.box !== "待裁決" || from === null || from === undefined || from === "來源不明") continue;
    out.set(from, [...(out.get(from) ?? []), t]);
  }
  for (const list of out.values()) list.sort((a, b) => a.number - b.number);
  return out;
}

// 來源那一站的框底下的一行：「N 筆停在這裡」，點開列出是哪幾筆。
// 卡片只畫在待裁決框，這裡只列編號與標題（純文字），連到各自的畫面。N 為 0 不畫。
export function StationNote({ tasks }: { tasks: Task[] }): ReactNode {
  const [open, setOpen] = useState(false);
  if (tasks.length === 0) return null;
  return (
    <div className="station-note" data-stay="">
      <UnstyledButton type="button" data-nav="" className="stay" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {tasks.length} 筆停在這裡
      </UnstyledButton>
      {open ? (
        <div className="stay-list">
          {tasks.map((t) => (
            <a key={t.number} href={`#/task/${t.number}`} title={`#${t.number} ${t.title}`}>
              #{t.number} {t.title}
            </a>
          ))}
        </div>
      ) : null}
    </div>
  );
}
