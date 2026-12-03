import { Box, List, Text as MText, Title } from "@mantine/core";
import type { ReactNode } from "react";
import type { Task } from "../shared/model.ts";

// 等廠主：每一筆旁邊寫它在等廠主做什麼。
export function Waiting({ tasks }: { tasks: Task[] }): ReactNode {
  const waiting = tasks.filter((t) => t.line.waiting.length > 0);
  return (
    <Box component="section" id="waiting" className="waiting" aria-label="等廠主">
      <Title order={2} size="h3" mb="sm">
        等廠主
      </Title>
      {waiting.length === 0 ? (
        <MText>沒有任務在等廠主</MText>
      ) : (
        <List listStyleType="none" spacing="xs">
          {waiting.map((t) => (
            <List.Item key={t.number}>
              <a href={`#task-${t.number}`}>
                #{t.number}　{t.title}
              </a>
              　<span className="waiting-for">{t.line.waiting.join("；")}</span>
            </List.Item>
          ))}
        </List>
      )}
    </Box>
  );
}
