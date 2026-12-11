import { Button, List, TextInput } from "@mantine/core";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { EventResult, GateCell, GateSettings } from "../../shared/model.ts";
import { sendAction } from "../api.ts";
import { LoosenDialog } from "./LoosenDialog.tsx";

export const NOT_EFFECTIVE_NOW = "下一次排任務起生效";
const STALE_MARK = "別人先改了";

export async function fetchSettings(): Promise<GateSettings> {
  // seed 模式用網址參數選哪一種 factory.json；github 模式 server 不看它。
  const variant = new URLSearchParams(window.location.search).get("seed-factory");
  const url = variant ? `/api/settings?seed-factory=${encodeURIComponent(variant)}` : "/api/settings";
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as GateSettings;
}

export function parseParallel(text: string): { value: number | null; reason: string | null } {
  const t = text.trim();
  if (t === "") return { value: null, reason: "請填最大工人數量，1 到 32 的整數" };
  if (!/^\d+$/.test(t)) return { value: null, reason: "要是 1 到 32 的整數" };
  const n = Number(t);
  if (n < 1 || n > 32) return { value: null, reason: "要在 1 到 32 之間" };
  return { value: n, reason: null };
}

type Save = (body: unknown) => Promise<EventResult>;

export function SettingsContent(props: {
  load?: () => Promise<GateSettings>;
  save?: Save;
}): ReactNode {
  const load = props.load ?? fetchSettings;
  const save: Save = props.save ?? ((body) => sendAction("/api/settings", body));
  const [settings, setSettings] = useState<GateSettings | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cells, setCells] = useState<Record<string, GateCell>>({});
  const [parallelText, setParallelText] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const reload = useCallback(async (): Promise<void> => {
    try {
      const s = await load();
      setSettings(s);
      setLoadError(null);
      setCells({ ...s.cells });
      setParallelText(s.parallel === null ? "" : String(s.parallel));
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : String(e));
    }
  }, [load]);

  useEffect(() => {
    void reload();
    // 只在掛上時讀一次。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loadError !== null) return <p role="alert" className="settings-error">設定讀不到：{loadError}</p>;
  if (settings === null) return <p role="status">讀取設定中</p>;
  if (settings.status !== "ok") {
    return <p role="alert" className="settings-error">設定讀不到：{settings.error ?? "原因不明"}</p>;
  }

  const gates = settings.gates;
  const parallel = parseParallel(parallelText);
  const original = settings.parallel === null ? "" : String(settings.parallel);
  const dirty =
    gates.some((g) => cells[g.id] !== settings.cells[g.id]) || parallelText.trim() !== original;
  const parallelReasonShown = parallelText.trim() !== "" || settings.parallel !== null ? parallel.reason : null;
  const canSave = settings.saveable && dirty && parallel.value !== null && !pending;

  const matched = settings.presets.find((p) => gates.every((g) => p.gates[g.id] === cells[g.id]));
  const currentPreset = gates.some((g) => cells[g.id] === "unreadable") ? "unreadable" : (matched?.id ?? "custom");

  const released = gates.filter((g) => settings.cells[g.id] === "stop" && cells[g.id] === "auto");

  const doSave = async (): Promise<void> => {
    if (parallel.value === null) return;
    setConfirming(false);
    setError(null);
    setDone(false);
    setPending(true);
    const r = await save({ cells, parallel: parallel.value, sha: settings.factory_sha });
    setPending(false);
    if (r.ok) {
      await reload();
      setDone(true);
    } else {
      setError(r.error);
      if (r.error.includes(STALE_MARK)) await reload();
    }
  };

  const onSave = (): void => {
    if (released.length > 0) setConfirming(true);
    else void doSave();
  };

  return (
    <div className="settings-content">
      {settings.legacy !== null ? (
        <p className="settings-legacy" role="note">
          現在用的是舊的 dispatch.autopilot。
          {settings.legacy.when === "all"
            ? "它對所有任務自動。"
            : `舊設定只對帶這幾個標籤的任務自動：${settings.legacy.when.join("、")}。`}
          儲存之後改用下面的五格，舊設定不再算。
        </p>
      ) : null}

      <TextInput
        className="settings-parallel"
        label="最大工人數量"
        type="text"
        inputMode="numeric"
        aria-label="最大工人數量"
        aria-invalid={parallelReasonShown !== null}
        value={parallelText}
        placeholder={settings.parallel === null ? "沒有設定" : undefined}
        onChange={(e) => {
          setParallelText(e.currentTarget.value);
          setDone(false);
        }}
      />
      {settings.parallel === null ? <p className="settings-hint">沒有設定</p> : null}
      {parallelReasonShown !== null ? <p className="settings-error" role="alert">{parallelReasonShown}</p> : null}

      <div className="settings-presets" role="group" aria-label="套餐">
        {settings.presets.map((p) => (
          <Button
            key={p.id}
            variant="default"
            aria-pressed={currentPreset === p.id}
            onClick={() => {
              setCells({ ...p.gates });
              setDone(false);
            }}
          >
            {p.name}
          </Button>
        ))}
        <Button variant="default" aria-pressed={currentPreset === "custom"} disabled>
          自訂
        </Button>
      </div>

      <List className="settings-gates" listStyleType="none">
        {gates.map((g) => (
          <List.Item key={g.id} data-gate={g.id}>
            <span>{g.name}</span>
            {cells[g.id] === "unreadable" ? (
              <span className="settings-unreadable">讀不懂</span>
            ) : (
              <span role="radiogroup" aria-label={g.name}>
                {(["stop", "auto"] as const).map((v) => (
                  <Button
                    key={v}
                    variant="default"
                    role="radio"
                    aria-checked={cells[g.id] === v}
                    onClick={() => {
                      setCells({ ...cells, [g.id]: v });
                      setDone(false);
                    }}
                  >
                    {v === "stop" ? "停" : "自動"}
                  </Button>
                ))}
              </span>
            )}
          </List.Item>
        ))}
      </List>

      <p className="settings-always">
        不論怎麼設，照樣停：{settings.always_stop.join("、")}
      </p>

      <div className="settings-save">
        <Button disabled={!canSave} onClick={onSave}>儲存</Button>
        <span className="settings-effect">{NOT_EFFECTIVE_NOW}</span>
        {pending ? <span role="status">送出中</span> : null}
      </div>
      {error !== null ? <p className="settings-error" role="alert">儲存失敗：{error}</p> : null}
      {done && error === null ? <p role="status">已儲存，{NOT_EFFECTIVE_NOW}</p> : null}

      {confirming ? (
        <LoosenDialog
          released={released}
          alwaysStop={settings.always_stop}
          onConfirm={() => void doSave()}
          onCancel={() => setConfirming(false)}
        />
      ) : null}
    </div>
  );
}
