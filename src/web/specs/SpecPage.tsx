import { useCallback, useEffect, useState } from "react";
import type { SpecFeature } from "../../shared/model.ts";
import { ApprovalBar, GATES, gateStates } from "./ApprovalBar.tsx";
import { SpecEditor, type EditableFile } from "./SpecEditor.tsx";

const DOCS: EditableFile[] = ["requirements.md", "design.md", "tasks.md"];

// 一個功能的三份文件與 spec.json。spec.json 只有 pre，沒有編輯框。
export function SpecView({ feature, reload }: { feature: SpecFeature; reload: () => void }) {
  const states = gateStates(feature);
  return (
    <article>
      <h2>{feature.name}</h2>
      {feature.issue === null ? <p role="alert">找不到來源任務</p> : <p>來源任務 #{feature.issue}</p>}

      <table>
        <thead>
          <tr>
            <th>道</th>
            <th>generated</th>
            <th>approved</th>
          </tr>
        </thead>
        <tbody>
          {GATES.map((g) => (
            <tr key={g}>
              <td>{g}</td>
              <td>{states ? String(states[g].generated) : "讀不懂"}</td>
              <td>{states ? String(states[g].approved) : "讀不懂"}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <ApprovalBar feature={feature} onDone={reload} />

      {DOCS.map((f) => (
        <section key={f}>
          <h3>{f}</h3>
          <SpecEditor feature={feature} file={f} onSaved={reload} />
        </section>
      ))}

      <section>
        <h3>spec.json（唯讀）</h3>
        <pre>{feature.spec_json.content}</pre>
      </section>
    </article>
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

  if (error !== null) return <p role="alert">{error}</p>;
  if (!feature) return <p>讀取中</p>;
  return <SpecView feature={feature} reload={() => void load()} />;
}
