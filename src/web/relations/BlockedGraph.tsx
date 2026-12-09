import { Box, Title, useComputedColorScheme } from "@mantine/core";
import {
  Handle,
  Position,
  ReactFlow,
  getBezierPath,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import { useMemo, type ReactNode } from "react";
import type { Task } from "../../shared/model.ts";
import { HelpButton } from "../help/HelpButton.tsx";
import { graph, type BlockedGraph as Drawn } from "./graph.ts";
import type { RelationView } from "./useRelations.ts";

// 內層最小高度。圖比它高時外框捲動，不縮放。
export const FLOW_HEIGHT = 320;

type BoxData = { number: number; title: string; marks: string[] };
type BoxNode = Node<BoxData, "blocked">;
type PathData = { look: "open" | "closed"; from: string; to: string };
type PathEdge = Edge<PathData, "blocked">;

// 框是一個連結：點擊與鍵盤（Enter）由瀏覽器處理，不靠 React Flow 的選取，也不是按鈕。
function BoxView({ data }: NodeProps<BoxNode>): ReactNode {
  const marked = data.marks.length > 0;
  return (
    <>
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <Handle type="source" position={Position.Right} isConnectable={false} />
      <div className={`blocked-box${marked ? " marked" : ""} nodrag nopan`} data-blocked-box={data.number}>
        <a href={`#task-${data.number}`} title={data.title}>
          <span className="blocked-box-number">#{data.number}</span>
          {marked ? <span className="blocked-box-marks">{data.marks.join("　")}</span> : null}
        </a>
      </div>
    </>
  );
}

function PathView(props: EdgeProps<PathEdge>): ReactNode {
  const data = props.data!;
  const [d] = getBezierPath({
    sourceX: props.sourceX,
    sourceY: props.sourceY,
    sourcePosition: props.sourcePosition,
    targetX: props.targetX,
    targetY: props.targetY,
    targetPosition: props.targetPosition,
  });
  return (
    <g className={`blocked-edge ${data.look}`} data-from={data.from} data-to={data.to}>
      <path className="blocked-edge-line" d={d} />
      <path className="blocked-edge-head" d="M 0 0 L -9 -5 L -9 5 z" transform={`translate(${props.targetX} ${props.targetY})`} />
    </g>
  );
}

// 定義在元件外面，React Flow 才不會每次重畫都當成新型別。
const nodeTypes = { blocked: BoxView };
const edgeTypes = { blocked: PathView };

// 先後區。只能看：不能拖、不能連線、不能縮放。沒有任何先後關係時整區不出現。
export function BlockedGraph({
  tasks,
  relations,
}: {
  tasks: Task[];
  relations: Record<number, RelationView>;
}): ReactNode {
  const scheme = useComputedColorScheme("light");
  const g: Drawn = useMemo(() => graph(tasks, relations), [tasks, relations]);

  const nodes = useMemo<BoxNode[]>(
    () =>
      g.boxes.map((b) => ({
        id: b.id,
        type: "blocked",
        position: { x: b.x, y: b.y },
        width: b.width,
        height: b.height,
        draggable: false,
        connectable: false,
        selectable: false,
        focusable: false,
        data: { number: b.number, title: b.title, marks: b.marks },
      })),
    [g],
  );
  const edges = useMemo<PathEdge[]>(
    () =>
      g.edges.map((e) => ({
        id: e.id,
        type: "blocked",
        source: e.from,
        target: e.to,
        selectable: false,
        focusable: false,
        data: { look: e.look, from: e.from, to: e.to },
      })),
    [g],
  );

  if (g.boxes.length === 0) return null;
  const height = Math.max(FLOW_HEIGHT, g.height);

  return (
    <Box component="section" id="blocked" className="blocked-section" aria-label="先後">
      <div className="heading-row">
        <Title order={2} size="h3" mb="sm">
          先後
        </Title>
        <HelpButton block="任務串（依賴圖）" />
      </div>
      <div className="blocked-flow" role="group" aria-label="任務的先後">
        {/* .react-flow 是 100% × 100% 的父層尺寸，所以父層要有明確寬高。 */}
        <div className="blocked-canvas" style={{ width: g.width, height }}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            forceColorMode={scheme}
            width={g.width}
            height={height}
            defaultViewport={{ x: 0, y: 0, zoom: 1 }}
            nodesDraggable={false}
            nodesConnectable={false}
            nodesFocusable={false}
            edgesFocusable={false}
            edgesReconnectable={false}
            elementsSelectable={false}
            panOnDrag={false}
            panOnScroll={false}
            zoomOnScroll={false}
            zoomOnPinch={false}
            zoomOnDoubleClick={false}
            preventScrolling={false}
          />
        </div>
      </div>
    </Box>
  );
}
