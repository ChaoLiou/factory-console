import { Table } from "@mantine/core";
import type { ReactNode } from "react";
import { GoBack } from "../icons/index.ts";
import { Icon } from "../icons/Icon.tsx";
import { OfParent, useSubtask } from "../relations/SubtaskContext.tsx";
import { SeverityBadge } from "../severity/SeverityBadge.tsx";
import { Mark } from "./Mark.tsx";
import type { HistoryTask, Thread } from "./threads.ts";

// 本地日期 YYYY-MM-DD。沒有就「—」，讀不懂就原樣回。
export function dayOf(closedAt: string | null): string {
  if (closedAt === null) return "—";
  const d = new Date(closedAt);
  if (Number.isNaN(d.getTime())) return closedAt;
  const p2 = (n: number): string => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

// 類型只改顯示。值（feature、bug、copy、chore）不動，篩選與標籤都照舊。
export const KIND_TEXT: Record<string, string> = { feature: "功能", bug: "修錯", copy: "文案", chore: "雜務" };

export function kindOf(t: HistoryTask): string {
  return t.kind_labels
    .map((l) => l.replace(/^fac-kind-/, ""))
    .map((k) => KIND_TEXT[k] ?? k)
    .join("、");
}

function range(th: Thread): string {
  if (th.first === null || th.last === null) return "—";
  return `${dayOf(th.first)} – ${dayOf(th.last)}`;
}

// 編號後緊接 of #M，標題用去代號的那一份。搜尋與過濾仍讀原標題（在 filterThreads）。
export function NumberOf({ t }: { t: { number: number; title: string } }): ReactNode {
  const v = useSubtask(t);
  return (
    <>
      <a href={`#/task/${t.number}`}>#{t.number}</a>
      {v.of === null ? null : (
        <>
          {" "}
          <OfParent of={v.of} link={false} />
        </>
      )}
    </>
  );
}

function Link({ t, query }: { t: HistoryTask; query: string }): ReactNode {
  const v = useSubtask(t);
  return (
    <>
      <NumberOf t={t} /> <SeverityBadge severity={t.severity} /> <Mark text={v.shown} query={query} />
    </>
  );
}

function Head({ t }: { t: { number: number; title: string } }): ReactNode {
  const v = useSubtask(t);
  return (
    <span className="history-head">
      {" "}
      #{t.number}
      {v.of === null ? null : (
        <>
          {" "}
          <OfParent of={v.of} link={false} />
        </>
      )}{" "}
      {v.shown}
    </span>
  );
}

const NO_DATA = "還沒有資料";

// 經過、PR 兩格。對不到寫「還沒有資料」，不寫 0。
function RouteCell({ t }: { t: HistoryTask }): ReactNode {
  if (t.stations === null) return <Table.Td>{NO_DATA}</Table.Td>;
  return (
    <Table.Td>
      {t.stations} 站{t.back !== null && t.back > 0 && <span className="history-back">
          {" "}
          <Icon of={GoBack} size={14} label="退回" />
          {t.back}
        </span>}
    </Table.Td>
  );
}
const prText = (t: HistoryTask): string => (t.prs === null ? NO_DATA : t.prs.map((n) => `#${n}`).join("、") || "—");

// 命中之外保留下來的畫淡一點。沒有搜尋時 matched 沒填，不淡。
const dim = (t: HistoryTask): string => (t.matched === false ? " history-kept" : "");

interface Props {
  threads: Thread[];
  query: string;
  // 每條脈絡畫成展開還是收合。
  isOpen: (id: number) => boolean;
  onPick: (id: number) => void;
}

export function ThreadTable({ threads, query, isOpen, onPick }: Props): ReactNode {
  return (
    <div className="history-threads">
      {threads.map((th) => (
        <details key={th.id} className="history-thread" open={isOpen(th.id)}>
          <summary
            onClick={(e) => {
              // 收合由這一頁自己記，不交給瀏覽器，搜尋時才能蓋過去再還原。
              e.preventDefault();
              onPick(th.id);
            }}
          >
            <span>
              {th.masters} 筆主任務 · {th.children_count} 筆子任務
            </span>
            {th.entries[0] !== undefined && <Head t={th.entries[0].task} />}
            <span className="history-range">{range(th)}</span>
          </summary>
          <Table>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>任務</Table.Th>
                <Table.Th>類型</Table.Th>
                <Table.Th>經過</Table.Th>
                <Table.Th>PR</Table.Th>
                <Table.Th>關閉</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {th.entries.flatMap((e) => {
                const rows: ReactNode[] = [
                  <Table.Tr key={e.task.number} className={`history-master${dim(e.task)}`} data-depth={e.depth}>
                    <Table.Td style={{ paddingInlineStart: `${0.5 + Math.min(e.depth, 3)}rem` }}>
                      {/* 「衍生自」的標記不畫，位置留著：要先定記法，不在這一筆。 */}
                      <span className="history-derived" />
                      {e.open_parent !== null && <span className="history-tag">主任務 #{e.open_parent} 還開著</span>}
                      <Link t={e.task} query={query} />
                      {e.children.length > 0 && <span className="history-count"> {e.children.length} 筆子任務</span>}
                    </Table.Td>
                    <Table.Td>{kindOf(e.task)}</Table.Td>
                    <RouteCell t={e.task} />
                    <Table.Td>{prText(e.task)}</Table.Td>
                    <Table.Td>{dayOf(e.task.closed_at)}</Table.Td>
                  </Table.Tr>,
                ];
                for (const c of e.children) {
                  rows.push(
                    <Table.Tr key={c.number} className={`history-child${dim(c)}`}>
                      <Table.Td style={{ paddingInlineStart: `${1.5 + Math.min(e.depth, 3)}rem` }}>
                        <Link t={c} query={query} />
                      </Table.Td>
                      <Table.Td>{kindOf(c)}</Table.Td>
                      <RouteCell t={c} />
                      <Table.Td>{prText(c)}</Table.Td>
                      <Table.Td>{dayOf(c.closed_at)}</Table.Td>
                    </Table.Tr>,
                  );
                }
                return rows;
              })}
            </Table.Tbody>
          </Table>
        </details>
      ))}
    </div>
  );
}
