import { Button, List } from "@mantine/core";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { DispatchRun } from "../../shared/model.ts";
import { sendAction } from "../api.ts";

// 純畫面：正在跑時按鈕關掉；跑完顯示派工清單，其他行與錯誤輸出原樣放下面。
export function DispatchView({
  run,
  error,
  onRun,
}: {
  run: DispatchRun | null;
  error?: string | undefined;
  onRun: () => void;
}): ReactNode {
  const running = run?.running ?? false;
  return (
    <section className="dispatch" aria-label="跑派工">
      <Button type="button" disabled={running} onClick={onRun}>
        {running ? "派工跑著" : "跑派工"}
      </Button>
      {error ? <p className="error">{error}</p> : null}
      {run && !running ? (
        <div className="dispatch-result">
          <h3>這一輪派了</h3>
          {run.jobs.length === 0 ? (
            <p>沒有派任何任務</p>
          ) : (
            <List>
              {run.jobs.map((j) => (
                <List.Item key={`${j.issue}-${j.label}`}>
                  #{j.issue} {j.label} → {j.skill}
                </List.Item>
              ))}
            </List>
          )}
          {run.others.length > 0 ? <pre className="dispatch-others">{run.others.join("\n")}</pre> : null}
          {run.stderr !== "" ? <pre className="dispatch-stderr">{run.stderr}</pre> : null}
        </div>
      ) : null}
    </section>
  );
}

// 正在跑的時候每三秒重讀一次，跑完就停。
export function DispatchButton(): ReactNode {
  const [run, setRun] = useState<DispatchRun | null>(null);
  const [error, setError] = useState<string | undefined>(undefined);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/dispatch");
      if (res.ok) setRun((await res.json()) as DispatchRun);
    } catch {
      // 讀不到就維持原樣。
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!run?.running) return;
    const t = setInterval(() => void refresh(), 3000);
    return () => clearInterval(t);
  }, [run?.running, refresh]);

  const onRun = (): void => {
    setError(undefined);
    void sendAction("/api/dispatch/run", {}).then((r) => {
      if (!r.ok) setError(r.error);
      void refresh();
    });
  };

  return <DispatchView run={run} error={error} onRun={onRun} />;
}
