import { useState, type CSSProperties, type ReactNode } from 'react';
import type { NodeSnap } from '../gen/ws.ts';
import { isFlashing, lineText, MAX_LINES, type Card } from '../alerts/group.ts';
import { levelView } from '../alerts/style.ts';
import { cn } from '../lib/utils.ts';

export interface AlertCardProps {
  card: Card;
  nodes: Record<number, NodeSnap>;
  onSelect: (id: number) => void;
  onMinimize: () => void;
  onDismiss?: () => void; // given only to estimate cards: a safety or unverified card is never closed
  actions?: ReactNode; // Acknowledge and Resolve (P22-3)
  pendingIds?: ReadonlySet<number>; // alerts whose Acknowledge the host has not confirmed yet
}
const LABEL = { slim: 'estimate', unauth: 'unverified' } as const;
const FLASH: Record<string, string> = { WARNING: 'var(--color-level-warning)', DANGER: 'var(--color-level-danger)' };
const BTN = 'min-h-11 rounded-xl border border-line bg-surface-2 px-4 text-base font-semibold text-fg hover:bg-surface-3';

export default function AlertCard({ card, nodes, onSelect, onMinimize, onDismiss, actions, pendingIds }: AlertCardProps) {
  const [open, setOpen] = useState(false);
  const node = card.node_id === null ? undefined : nodes[card.node_id];
  const nodeId = card.node_id;
  const lines = open ? card.lines : card.lines.slice(0, MAX_LINES);
  const more = card.lines.length - lines.length;
  const flash = isFlashing(card), quiet = card.kind !== 'responder', v = levelView(card.level);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: mouse shortcut only; the keyboard path is the heading button below
    <section data-testid={`card-${card.key}`} data-kind={card.kind} onClick={() => card.node_id !== null && onSelect(card.node_id)}
      style={flash ? ({ '--flash-on': FLASH[card.level] ?? 'var(--color-fg)' } as CSSProperties) : undefined}
      className={cn('enter rounded-card border-2 bg-surface p-5 text-fg shadow-lg shadow-black/30', quiet ? 'border-dashed border-dim' : 'border-card-border', flash && 'flash')}>
      {card.kind === 'responder'
        ? <h3 className={cn('mb-3 rounded-xl text-xl font-bold', v.box)}>
          {nodeId === null
            ? <span className="flex min-h-11 items-center gap-2 px-3 py-1"><span aria-hidden="true">{v.icon}</span><span>{v.word}</span><span>{node?.alias ?? 'Unknown node'}</span></span>
            : <button type="button" className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-1 text-left font-bold" onClick={(e) => { e.stopPropagation(); onSelect(nodeId); }}><span aria-hidden="true">{v.icon}</span><span>{v.word}</span><span>{node?.alias ?? 'Unknown node'}</span></button>}
        </h3>
        : <p className="mb-2"><span className="rounded-full bg-surface-2 px-3 py-1 text-sm font-semibold text-dim">{LABEL[card.kind]}</span></p>}
      <ul className="m-0 list-none space-y-1 p-0">
        {lines.map((l) => (
          <li key={l.alert.alert_id} className={cn('text-xl font-bold', quiet && 'text-dim')}>
            {lineText(l.alert, node)}
            {l.count > 1 && <span className="ml-2 rounded-full bg-surface-2 px-2.5 text-base text-fg">×{l.count}</span>}
            {l.cleared && <span className="ml-2 text-base font-normal text-dim">cleared</span>}
            {pendingIds && l.ids.some((i) => pendingIds.has(i)) && <span className="ml-2 text-base font-normal text-dim">ack pending</span>}
          </li>
        ))}
      </ul>
      {more > 0 && <button type="button" className="mt-2 min-h-11 text-base font-semibold underline" onClick={(e) => { e.stopPropagation(); setOpen(true); }}>+{more} more</button>}
      <div className="mt-3 flex flex-wrap gap-2">
        {actions}
        <button type="button" className={BTN} onClick={(e) => { e.stopPropagation(); onMinimize(); }}>Minimize</button>
        {onDismiss && <button type="button" className={BTN} onClick={(e) => { e.stopPropagation(); onDismiss(); }}>Dismiss</button>}
      </div>
    </section>
  );
}
