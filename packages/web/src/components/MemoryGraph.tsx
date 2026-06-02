import { type MemoryGraphEdge, type MemoryGraphNode } from '../api';
import { useI18n } from '../i18n-context';
import type { MessageKey } from '../i18n';

interface MemoryGraphProps {
  nodes: MemoryGraphNode[];
  edges: MemoryGraphEdge[];
}

interface PositionedNode extends MemoryGraphNode {
  x: number;
  y: number;
}

export default function MemoryGraph({ nodes, edges }: MemoryGraphProps): JSX.Element {
  const { t } = useI18n();
  const positioned = positionNodes(nodes.slice(0, 36));
  const byId = new Map(positioned.map((node) => [node.id, node]));
  const visibleEdges = edges
    .map((edge) => ({ edge, from: byId.get(edge.from), to: byId.get(edge.to) }))
    .filter((item): item is { edge: MemoryGraphEdge; from: PositionedNode; to: PositionedNode } => Boolean(item.from && item.to))
    .slice(0, 80);

  if (nodes.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-gray-800 bg-gray-900/50 px-4 py-10 text-center text-sm text-gray-500">
        {t('graph.empty')}
      </div>
    );
  }

  return (
    <div className="relative min-h-[420px] overflow-hidden rounded-lg border border-gray-800 bg-gray-950">
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {visibleEdges.map(({ edge, from, to }, index) => (
          <line
            key={`${edge.from}-${edge.to}-${index}`}
            x1={from.x}
            y1={from.y}
            x2={to.x}
            y2={to.y}
            stroke={edge.kind === 'contains' ? 'rgb(34 211 238 / 0.28)' : 'rgb(148 163 184 / 0.2)'}
            strokeWidth={Math.max(0.15, Math.min(0.65, edge.weight * 0.55))}
          />
        ))}
      </svg>
      {positioned.map((node) => (
        <div
          key={node.id}
          className={`absolute max-w-[150px] -translate-x-1/2 -translate-y-1/2 rounded-md border px-2 py-1 shadow-lg shadow-black/30 ${nodeClass(node)}`}
          style={{ left: `${node.x}%`, top: `${node.y}%` }}
          title={`${kindLabel(node.kind, t)}: ${node.label}`}
        >
          <div className="truncate text-xs font-semibold">{node.label}</div>
          <div className="mt-0.5 text-[10px] opacity-70">
            {t('graph.nodeMeta', { kind: kindLabel(node.kind, t), weight: Math.round(node.weight * 100) })}
          </div>
        </div>
      ))}
    </div>
  );
}

function positionNodes(nodes: MemoryGraphNode[]): PositionedNode[] {
  const centerX = 50;
  const centerY = 50;
  return nodes.map((node, index) => {
    const ring = node.kind === 'topic' ? 18 : node.kind === 'source' ? 36 : 30;
    const angle = (index / Math.max(nodes.length, 1)) * Math.PI * 2;
    const offset = node.kind === 'topic' ? 0 : node.kind === 'source' ? 0.35 : 0.15;
    return {
      ...node,
      x: centerX + Math.cos(angle + offset) * ring,
      y: centerY + Math.sin(angle + offset) * ring,
    };
  });
}

function kindLabel(
  kind: MemoryGraphNode['kind'],
  t: (key: MessageKey, params?: Record<string, string | number>) => string,
): string {
  switch (kind) {
    case 'entity': return t('graph.kind.entity');
    case 'topic': return t('graph.kind.topic');
    case 'source': return t('graph.kind.source');
  }
}

function nodeClass(node: MemoryGraphNode): string {
  if (node.kind === 'topic') {
    return 'border-cyan-500/40 bg-cyan-500/15 text-cyan-100';
  }
  if (node.kind === 'source') {
    return 'border-amber-500/40 bg-amber-500/15 text-amber-100';
  }
  switch (node.type) {
    case 'person': return 'border-blue-500/40 bg-blue-500/15 text-blue-100';
    case 'org': return 'border-purple-500/40 bg-purple-500/15 text-purple-100';
    case 'tech': return 'border-green-500/40 bg-green-500/15 text-green-100';
    default: return 'border-pink-500/40 bg-pink-500/15 text-pink-100';
  }
}
