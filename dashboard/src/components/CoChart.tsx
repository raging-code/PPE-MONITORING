import type { TrendLimits } from '../alerts/trend.ts';
import { plot, TREND_WINDOW_MS } from '../alerts/trend.ts';

export interface CoChartProps { alias: string; history: number[][] | undefined; now: number; limits: TrendLimits; unreliable?: boolean }
const LINE = { x1: 0, x2: 100, vectorEffect: 'non-scaling-stroke', strokeDasharray: '2 4', strokeWidth: 1.5, stroke: 'currentColor' } as const;

// patch: premium-co-chart
// One small CO chart per responder (3.2, decided): the current reading large at the top, then the last 30 minutes in ppm with dotted lines at the warning and
// danger limits. Tier 1 has no forecast line. The line is the accent ink because the chart is a history, not a state: level colour stays on the cards.
// Labels are HTML, so they stay at 14 px or more however the box is stretched.
export default function CoChart({ alias, history, now, limits, unreliable }: CoChartProps) {
  const p = plot(history, now, limits), mins = TREND_WINDOW_MS / 60000;
  const tail = p.segments.length ? p.segments[p.segments.length - 1].split(' ').pop() : undefined;
  const end = tail ? tail.split(',').map(Number) : null; // [x %, y %] of the newest point
  return (
    <section aria-label={`${alias} CO trend`} data-testid="co-chart" className="rounded-2xl border border-line bg-surface-2/60 p-5">
      <h2 className="m-0 text-sm font-semibold text-dim"><span className="sr-only">{alias} </span>CO, last {mins} minutes</h2>
      <p data-testid="co-now" className={p.last ? 'm-0 mt-1 text-4xl font-bold tracking-tight text-fg' : 'm-0 mt-2 text-lg font-semibold text-dim'}>{p.last ? `${p.last[1].toFixed(1)} ppm` : 'No CO readings yet'}</p>
      <div className="relative mt-8 h-32 text-accent">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={`CO in ppm, last ${mins} minutes, with lines at ${limits.warn} and ${limits.danger} ppm`} className="h-full w-full">
          <line data-testid="line-warn" y1={p.yWarn} y2={p.yWarn} {...LINE} className="text-level-warning opacity-50" />
          <line data-testid="line-danger" y1={p.yDanger} y2={p.yDanger} {...LINE} className="text-red-400 opacity-50" />
          {p.segments.map((s, i) => {
            const pts = s.split(' ');
            return (
              <g key={i}>
                <polygon points={`${s} ${pts[pts.length - 1].split(',')[0]},96 ${pts[0].split(',')[0]},96`} fill="currentColor" opacity={0.08} />
                <polyline data-testid="co-line" points={s} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              </g>
            );
          })}
        </svg>
        {end && <span aria-hidden="true" className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-accent bg-surface-2" style={{ left: `${end[0]}%`, top: `${end[1]}%` }} />}
        <span className="absolute right-1 -translate-y-full px-1 text-sm font-medium text-dim" style={{ top: `${p.yDanger}%` }}>{limits.danger} ppm danger</span>
        <span className="absolute right-1 -translate-y-full px-1 text-sm font-medium text-level-warning" style={{ top: `${p.yWarn}%` }}>{limits.warn} ppm warning</span>
      </div>
      <p className="mt-2 flex justify-between text-sm text-dim"><span>{mins} min ago</span><span>now</span></p>
      {unreliable && <p role="status" className="mt-1 text-base font-semibold">CO unreliable: no new points on the line</p>}
    </section>
  );
}
