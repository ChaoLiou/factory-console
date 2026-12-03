import { Code, Stack, Table, Text, Title } from "@mantine/core";
import { useCallback, useEffect, useState } from "react";
import type { SpecFeature } from "../../shared/model.ts";
import { ApprovalBar, GATES, gateStates } from "./ApprovalBar.tsx";
import { SpecEditor, type EditableFile } from "./SpecEditor.tsx";

const DOCS: EditableFile[] = ["requirements.md", "design.md", "tasks.md"];

// 一個功能的三份文件與 spec.json。spec.json 只有 pre，沒有編輯框。
export function SpecView({ feature, reload }: { feature: SpecFeature; reload: () => void }) {
  const states = gateStates(feature);
  return (
    <Stack component="article" gap="md">
      <Title order={2}>{feature.name}</Title>
      {feature.issue === null ? <Text role="alert">找不到來源任務</Text> : <Text>來源任務 #{feature.issue}</Text>}

      <Table>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>道</Table.Th>
            <Table.Th>generated</Table.Th>
            <Table.Th>approved</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {GATES.map((g) => (
            <Table.Tr key={g}>
              <Table.Td>{g}</Table.Td>
              <Table.Td>{states ? String(states[g].generated) : "讀不懂"}</Table.Td>
              <Table.Td>{states ? String(states[g].approved) : "讀不懂"}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>

      <ApprovalBar feature={feature} onDone={reload} />

      {DOCS.map((f) => (
        <Stack component="section" key={f} gap="xs">
          <Title order={3}>{f}</Title>
          <SpecEditor feature={feature} file={f} onSaved={reload} />
        </Stack>
      ))}

      <Stack component="section" gap="xs">
        <Title order={3}>spec.json（唯讀）</Title>
        <Code block>{feature.spec_json.content}</Code>
      </Stack>
    </Stack>
  );
}

// 讀一個功能再畫出來。重讀就是再打一次 GET。
export function SpecPage({ name }: { name: string }) {
  const [feature, setFeature] = useState<SpecFeature | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/specs/${encodeURIComponent(name)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setFeature((await res.json()) as SpecFeature);
      setError(null);
    } catch (e) {
      setError(`讀不到：${e instanceof Error ? e.message : String(e)}`);
    }
  }, [name]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error !== null) return <Text role="alert">{error}</Text>;
  if (!feature) return <Text>讀取中</Text>;
  return <SpecView feature={feature} reload={() => void load()} />;
}
