import { Button, Card, Group, Stack, Text as MText } from "@mantine/core";
import { useState, type ReactNode } from "react";
import type { Task } from "../../shared/model.ts";
import { Heading } from "../heading/Heading.tsx";
import { factoryRows, type FactoryRow } from "./factoryRows.ts";
import { Definition, InfoButton } from "./InfoButton.tsx";
import type { GlossaryState } from "./useGlossary.ts";

function Row({ row, glossary }: { row: FactoryRow; glossary: GlossaryState }): ReactNode {
  const [open, setOpen] = useState(false);
  return (
    <div data-factory-row={row.key}>
      <Group gap="sm" wrap="nowrap">
        <MText size="sm" c="dimmed" w={96}>{row.key}</MText>
        <MText size="sm" fw={600}>{row.value}</MText>
        <InfoButton term={row.term} open={open} onToggle={() => setOpen((v) => !v)} />
      </Group>
      {open ? <Definition term={row.term} glossary={glossary} /> : null}
    </div>
  );
}

// 工廠底層：預設收起來，收起來只佔一行。展開、收起、點 i 都只改這個元件自己的 state。
export function FactoryPanel({ task, glossary }: { task: Task; glossary: GlossaryState }): ReactNode {
  const [open, setOpen] = useState(false);
  return (
    <section data-block="factory" aria-label="工廠底層" className="factory-panel">
      <Group justify="space-between" wrap="nowrap">
        <Heading title="工廠底層" sub="標籤、skill、派工" />
        <Button
          data-factory-toggle
          variant="default"
          size="xs"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "收起工廠底層" : "展開工廠底層"}
        </Button>
      </Group>
      {open ? (
        <Card withBorder>
          <Stack gap="xs">
            {factoryRows(task).map((r) => (
              <Row key={r.key} row={r} glossary={glossary} />
            ))}
          </Stack>
        </Card>
      ) : null}
    </section>
  );
}
