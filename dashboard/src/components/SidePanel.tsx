import type { ReactNode } from 'react';
import type { NodeSnap } from '../gen/ws.ts';
import type { ReadingDetail } from '../store/reducer.ts';
import { advisoryLine, readingRows, type ReadingLimits } from '../alerts/readings.ts';
import { cn } from '../lib/utils.ts';

export interface SidePanelProps {
  node: NodeSnap; now: number | null; detail?: ReadingDetail; k: ReadingLimits;
  advisory?: { risk: string; action: string; quality: 'high' | 'medium' | 'low' };
  children?: ReactNode; // the one CO chart slot (3.1)
}
// Side panel (3.1, 3.2): at most 8 rows, the advisory line and one chart. Grey is text colour only, so no new colour pair is introduced.
// S7-12 (ADR 0082): each row is a name on the left and its value on the right, under one short heading; the responder's name stays in it for screen readers only.
export default function SidePanel({ node, now, detail, k, advisory, children }: SidePanelProps) {
  const rows = readingRows(node, now, detail, k), last = rows[rows.length - 1], adv = advisory && advisoryLine(advisory);
  return (
    <aside aria-label="Readings" data-testid="side" className="space-y-3 rounded-card border border-line bg-surface p-4 sm:p-5">
      <h2 className="m-0 text-base font-bold text-dim"><span className="sr-only">{node.alias} readings</span><span aria-hidden="true">Readings</span></h2>
      <dl className="m-0 space-y-1.5">
        {rows.slice(0, -1).map((r) => (
          <div key={r.id} data-testid={`row-${r.id}`} data-tone={r.tone} className="flex flex-wrap items-baseline justify-between gap-x-3 rounded-xl bg-surface-2 px-3 py-2">
            <dt className="text-sm font-semibold text-dim">{r.label}</dt>
            <dd className={cn('m-0 text-base font-bold', r.tone === 'grey' && 'text-dim', r.tone === 'warning' && 'underline decoration-2', r.tone === 'danger' && 'text-red-400')}>
              <span aria-hidden="true">{r.tone === 'grey' ? '? ' : r.tone === 'warning' ? '▲ ' : r.tone === 'danger' ? '✖ ' : ''}</span>{r.text}
            </dd>
          </div>
        ))}
      </dl>
      <details data-testid={`row-${last.id}`}><summary className="min-h-11 cursor-pointer text-base font-semibold">{last.label}</summary><p className="m-0 text-base">{last.text}</p></details>
      {adv && <p data-testid="advisory-line" className={cn('m-0 text-base', adv.grey && 'text-dim')}>{adv.text} <span className="font-semibold">({adv.mark})</span></p>}
      <div data-testid="chart-slot">{children}</div>
    </aside>
  );
}
