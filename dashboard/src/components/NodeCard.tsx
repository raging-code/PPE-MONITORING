import type { CSSProperties } from 'react';
import type { AlertBody, NodeSnap } from '../gen/ws.ts';
import { badgeText } from '../alerts/group.ts';
import { lastSeenText } from '../alerts/readings.ts';
import { levelView } from '../alerts/style.ts';
import { cn } from '../lib/utils.ts';

export interface NodeCardProps {
  node: NodeSnap;
  badges: AlertBody[]; // at most 2, from badgesFor
  flashing: boolean;
  selected: boolean;
  onSelect: (id: number) => void;
  now?: number | null; // server time, for "last seen" (3.10)
  wearer?: string | null; // the alias of the firefighter who wears this jacket (ADR 0071), never a name
}

// Colour, icon and word come from node.level and nothing else (3.6).
// S7-12 (ADR 0082): one slim row (the name, the level, who wears it, battery, last seen) so the responders take one line of the screen instead of a tall block; a node is picked by it.
export default function NodeCard({ node, badges, flashing, selected, onSelect, now = null, wearer = null }: NodeCardProps) {
  const v = levelView(node.level);
  return (
    <button type="button" data-testid={`node-${node.node_id}`} aria-pressed={selected} onClick={() => onSelect(node.node_id)}
      style={flashing ? ({ '--flash-on': 'var(--color-fg)' } as CSSProperties) : undefined}
      className={cn('min-h-11 w-full rounded-2xl border-2 px-5 py-3 text-left shadow-lg shadow-black/25', v.box, selected ? 'border-fg' : 'border-transparent', flashing && 'flash')}>
      <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="flex items-center gap-2 text-lg font-bold"><span aria-hidden="true">{v.icon}</span><span>{node.alias}</span><span>{v.word}</span></span>
        {wearer && <span className="text-base">Worn by {wearer}</span>}
        <span className="text-base">Battery {node.bat_pct === null ? '?' : `${Math.round(node.bat_pct)}%`}</span>
        <span className="text-base">Last seen {lastSeenText(node.last_rx_ts, now)}</span>
        {badges.map((b) => <span key={b.alert_id} className="inline-block rounded bg-white px-2 text-sm font-semibold text-ink">{badgeText(b, node)}</span>)}
      </span>
    </button>
  );
}
