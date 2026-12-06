import { ActionIcon, Text as MText } from "@mantine/core";
import type { ReactNode } from "react";
import { InlineText } from "./inline-text.tsx";
import type { GlossaryState } from "./useGlossary.ts";

// i：一顆帶 aria-expanded 的原生按鈕，Enter 與空白鍵本來就能開關。
export function InfoButton({ term, open, onToggle }: { term: string; open: boolean; onToggle: () => void }): ReactNode {
  return (
    <ActionIcon
      data-info
      variant="subtle"
      size="sm"
      radius="xl"
      aria-label={`說明：${term}`}
      aria-expanded={open}
      onClick={onToggle}
    >
      <span aria-hidden="true">i</span>
    </ActionIcon>
  );
}

// 定義只從這一次讀到的 CONTEXT.md 與 CLAUDE.md 查。查不到就寫查不到，不自己編。
export function Definition({ term, glossary }: { term: string; glossary: GlossaryState }): ReactNode {
  if (glossary.phase === "idle" || glossary.phase === "loading") return <MText size="sm" className="definition">定義讀取中</MText>;
  if (glossary.phase === "unreadable") {
    return <MText size="sm" className="definition" role="status">讀不到定義：{glossary.reason}</MText>;
  }
  const hit = glossary.entries.find((e) => e.term === term);
  if (hit) {
    return (
      <MText size="sm" className="definition">
        <InlineText text={hit.definition} />
        <MText span size="xs" c="dimmed">　來源：{hit.source}</MText>
      </MText>
    );
  }
  return (
    <MText size="sm" className="definition">
      這個詞還沒有定義
      {glossary.missing.length > 0 ? `（${glossary.missing.join("、")} 讀不到）` : ""}
    </MText>
  );
}
