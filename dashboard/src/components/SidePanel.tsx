import type { ReactNode } from 'react';
import type { NodeSnap } from '../gen/ws.ts';
import type { MlInfo, ReadingDetail } from '../store/reducer.ts';
import { advisoryLine, readingRows, type ReadingLimits } from '../alerts/readings.ts';
import { cn } from '../lib/utils.ts';

export interface SidePanelProps {
  node: NodeSnap; now: number | null; detail?: ReadingDetail; ml?: MlInfo; k: ReadingLimits;
  advisory?: { risk: string; action: string; quality: 'high' | 'medium' | 'low' };
  children?: ReactNode; // the one CO chart slot (3.1)
  embedded?: boolean; // part 29.6: drawn inside the jacket card (no card of its own)
}
// Side panel (3.1, 3.2): at most 8 rows, the advisory line and one chart. Grey is text colour only, so no new colour pair is introduced.
// S7-12 (ADR 0082): each row is a name on the left and its value on the right, under one short heading; the responder's name stays in it for screen readers only.
// Part 29.7: inside the jacket card the rows become small tiles (name above, value below) on the left and the CO chart sits on the right, so the block reads as two tidy columns.
export default function SidePanel({ node, now, detail, ml, k, advisory, children, embedded = false }: SidePanelProps) {
  const rows = readingRows(node, now, detail, k, ml), last = rows[rows.length - 1], adv = advisory && advisoryLine(advisory);
  const list = (
    <dl className={cn('m-0', embedded ? 'grid grid-cols-2 gap-px border-y border-[#3a3f48] bg-[#3a3f48] md:grid-cols-3' : 'space-y-1.5')}>
      {rows.slice(0, -1).map((r) => (
        <div key={r.id} data-testid={`row-${r.id}`} data-tone={r.tone} className={cn(embedded ? 'flex min-h-[5.75rem] flex-col gap-1.5 bg-surface px-[22px] py-[18px]' : 'flex flex-wrap items-baseline justify-between gap-x-3 rounded-xl bg-surface-2 px-4 py-3')}>
          <dt className="text-base font-medium text-muted">{r.label}</dt>
          <dd className={cn('m-0 text-xl font-semibold text-fg', r.tone === 'grey' && 'text-muted text-lg font-semibold', r.tone === 'warning' && 'underline decoration-2', r.tone === 'danger' && 'text-red-400')}>
            <span aria-hidden="true">{r.tone === 'grey' ? '? ' : r.tone === 'warning' ? '▲ ' : r.tone === 'danger' ? '✖ ' : ''}</span>{r.text}
            {r.sub && (
              <span data-testid={`sub-${r.id}`} data-tone={r.sub.tone} className={cn('mt-1 block text-base font-medium', r.sub.tone === 'grey' ? 'text-muted' : 'text-fg', r.sub.tone === 'warning' && 'underline decoration-2')}>
                <span aria-hidden="true">{r.sub.tone === 'warning' ? '▲ ' : ''}</span>{r.sub.text}
              </span>
            )}
          </dd>
        </div>
      ))}
      {embedded && Array.from({ length: Math.max((3 - ((rows.length - 1) % 3)) % 3, (rows.length - 1) % 2) }, (_, i) => (
        <div key={`fill-${i}`} aria-hidden="true" className={cn('bg-surface', i >= (rows.length - 1) % 2 && 'hidden md:block', i >= (3 - ((rows.length - 1) % 3)) % 3 && 'md:hidden')} />
      ))}
    </dl>
  );
  const more = (
    <>
      <details data-testid={`row-${last.id}`}><summary className="min-h-11 cursor-pointer text-lg font-semibold">{last.label}</summary><p className="m-0 text-lg">{last.text}</p></details>
      {adv && <p data-testid="advisory-line" className={cn('m-0 text-lg', adv.grey && 'text-muted')}>{adv.text} <span className="font-semibold">({adv.mark})</span></p>}
    </>
  );
  const chart = <div data-testid="chart-slot">{children}</div>;
  return (
    <aside aria-label="Readings" data-testid="side" className={cn(embedded ? 'space-y-4 border-t border-line pt-5' : 'panel space-y-3 rounded-card border border-line p-4 sm:p-5')}>
      <h2 className="m-0 text-lg font-semibold text-muted"><span className="sr-only">{node.alias} readings</span><span aria-hidden="true">Readings</span></h2>
      {embedded
        ? <div className="space-y-4">{list}{more}{chart}</div>
        : <>{list}{more}{chart}</>}
    </aside>
  );
}
