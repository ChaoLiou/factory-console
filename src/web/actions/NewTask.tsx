import { Button, Stack, Textarea, TextInput } from "@mantine/core";
import { useEffect, useState, type ReactNode } from "react";
import { SendStatus, useSend } from "./common.tsx";

// 入口：一個標題與內文的表單。開任務時不貼任何 fac- 標籤，所以請求裡沒有標籤欄位。
// onDirtyChange：標題或內文有字就通知 true，都空就 false（視窗用它決定點外面關不關）。
export function NewTask({
  onDone,
  onDirtyChange,
}: {
  onDone?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}): ReactNode {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const dirty = title !== "" || body !== "";
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);
  const { pending, error, send } = useSend(onDone);
  return (
    <section className="new-task" aria-label="新任務">
      <h2>新任務</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send("/api/tasks", { title, body });
        }}
      >
        <Stack gap="xs">
          <TextInput label="標題" value={title} onChange={(e) => setTitle(e.currentTarget.value)} required />
          <Textarea label="內文" value={body} onChange={(e) => setBody(e.currentTarget.value)} />
          <Button type="submit" disabled={pending || title.trim() === ""}>開任務</Button>
          <SendStatus pending={pending} error={error} />
        </Stack>
      </form>
    </section>
  );
}
