import { useState, type ReactNode } from "react";
import { SendStatus, useSend } from "./common.tsx";

// 入口：一個標題與內文的表單。開任務時不貼任何 fac- 標籤，所以請求裡沒有標籤欄位。
export function NewTask({ onDone }: { onDone?: () => void }): ReactNode {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const { pending, error, send } = useSend(onDone);
  return (
    <section className="new-task" aria-label="開新任務">
      <h2>開新任務</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send("/api/tasks", { title, body });
        }}
      >
        <label>
          標題
          <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} required />
        </label>
        <label>
          內文
          <textarea value={body} onChange={(e) => setBody(e.target.value)} />
        </label>
        <button type="submit" disabled={pending || title.trim() === ""}>開任務</button>
        <SendStatus pending={pending} error={error} />
      </form>
    </section>
  );
}
