import type { ReactNode } from 'react';
import type { NodeSnap } from '../gen/ws.ts';
import type { ReadingDetail } from '../store/reducer.ts';
import { advisoryLine, readingRows, type ReadingLimits } from '../alerts/readings.ts';
import { cn } from '../lib/utils.ts';

export interface SidePanelProps {
  node: NodeSnap; now: number | null; detail?: ReadingDetail; k: ReadingLimits;
  advisory?: { risk: string; action: string; quality: 'high' | 'medium' | 'low' };
  children?: ReactNode; // the one CO chart slot (3.1)
  embedded?: boolean; // part 29.6: drawn inside the jacket card (no card of its own)
}
// Side panel (3.1, 3.2): at most 8 rows, the advisory line and one chart. Grey is text colour only, so no new colour pair is introduced.
// S7-12 (ADR 0082): each row is a name on the left and its value on the right, under one short heading; the responder's name stays in it for screen readers only.
// Part 29.7: inside the jacket card the rows become small tiles (name above, value below) on the left and the CO chart sits on the right, so the block reads as two tidy columns.
export default function SidePanel({ node, now, detail, k, advisory, children, embedded = false }: SidePanelProps) {
  const rows = readingRows(node, now, detail, k), last = rows[rows.length - 1], adv = advisory && advisoryLine(advisory);
  const list = (
    <dl className={cn('m-0', embedded ? 'grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-2 2xl:grid-cols-4' : 'space-y-1.5')}>
      {rows.slice(0, -1).map((r) => (
        <div key={r.id} data-testid={`row-${r.id}`} data-tone={r.tone} className={cn('rounded-xl border border-surface-3 bg-surface-2 px-3 py-2.5', embedded ? 'flex flex-col gap-1' : 'flex flex-wrap items-baseline justify-between gap-x-3')}>
          <dt className="text-sm font-bold text-fg/80">{r.label}</dt>
          <dd className={cn('m-0 text-lg font-extrabold text-fg', r.tone === 'grey' && 'text-fg/80 text-base font-bold', r.tone === 'warning' && 'underline decoration-2', r.tone === 'danger' && 'text-red-400')}>
            <span aria-hidden="true">{r.tone === 'grey' ? '? ' : r.tone === 'warning' ? '▲ ' : r.tone === 'danger' ? '✖ ' : ''}</span>{r.text}
          </dd>
        </div>
      ))}
    </dl>
  );
  const more = (
    <>
      <details data-testid={`row-${last.id}`}><summary className="min-h-11 cursor-pointer text-base font-semibold">{last.label}</summary><p className="m-0 text-base">{last.text}</p></details>
      {adv && <p data-testid="advisory-line" className={cn('m-0 text-base', adv.grey && 'text-dim')}>{adv.text} <span className="font-semibold">({adv.mark})</span></p>}
    </>
  );
  const chart = <div data-testid="chart-slot">{children}</div>;
  return (
    <aside aria-label="Readings" data-testid="side" className={cn(embedded ? 'space-y-3 border-t-2 border-surface-3 pt-4' : 'panel space-y-3 rounded-card border border-line p-4 sm:p-5')}>
      <h2 className="m-0 text-sm font-bold uppercase tracking-wide text-fg/80"><span className="sr-only">{node.alias} readings</span><span aria-hidden="true">Readings</span></h2>
      {embedded
        ? <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"><div className="space-y-3">{list}{more}</div>{chart}</div>
        : <>{list}{more}{chart}</>}
    </aside>
  );
}
