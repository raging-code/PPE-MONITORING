import { useMemo, useState, type PointerEvent } from 'react';
import type { TrendLimits } from '../alerts/trend.ts';
import { plot, TREND_WINDOW_MS } from '../alerts/trend.ts';

export interface CoChartProps { alias: string; history: number[][] | undefined; now: number; limits: TrendLimits; unreliable?: boolean }
const LINE = { x1: 0, x2: 100, vectorEffect: 'non-scaling-stroke', strokeDasharray: '2 4', strokeWidth: 1.5, stroke: 'currentColor' } as const;

// patch: premium-co-chart obsidian-co-chart
// One small CO chart per responder (3.2, decided), in the Obsidian look: the current reading large at the top left, Peak and Avg at the top right, then the last
// 30 minutes in ppm with dotted lines at the warning and danger limits. Moving over the chart shows the reading at that minute. Tier 1 has no forecast line.
// The line is the accent ink because the chart is a history, not a state: level colour stays on the cards. Labels are HTML, so they stay at 14 px or more.
export default function CoChart({ alias, history, now, limits, unreliable }: CoChartProps) {
  const mins = TREND_WINDOW_MS / 60000, from = now - TREND_WINDOW_MS;
  // ui-smooth: worked out once per reading; moving the mouse over the chart only changes the hover and reuses these.
  const { p, pts, top, peak, avg } = useMemo(() => {
    const p = plot(history, now, limits), lo = now - TREND_WINDOW_MS;
    const pts = (history ?? []).filter((q) => Number.isFinite(q[0]) && Number.isFinite(q[1]) && q[0] >= lo && q[0] <= now).map((q) => [q[0], Math.min(Math.max(q[1], 0), limits.clampMax)]);
    const top = Math.max(limits.danger, ...pts.map((q) => q[1])), peak = Math.max(0, ...pts.map((q) => q[1])), avg = pts.length ? pts.reduce((a, q) => a + q[1], 0) / pts.length : 0;
    return { p, pts, top, peak, avg };
  }, [history, now, limits]);
  const yOf = (ppm: number) => 4 + (1 - ppm / top) * 92; // the same scale as plot() in alerts/trend.ts
  const [hov, setHov] = useState<number | null>(null);
  const h = hov !== null && hov < pts.length ? pts[hov] : null, hx = h ? ((h[0] - from) / TREND_WINDOW_MS) * 100 : 0, ago = h ? Math.round((now - h[0]) / 60000) : 0;
  const tail = p.segments.length ? p.segments[p.segments.length - 1].split(' ').pop() : undefined;
  const end = tail ? tail.split(',').map(Number) : null; // [x %, y %] of the newest point
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!pts.length) return;
    const r = e.currentTarget.getBoundingClientRect(), t = from + ((e.clientX - r.left) / r.width) * TREND_WINDOW_MS;
    let best = 0;
    for (let i = 1; i < pts.length; i++) if (Math.abs(pts[i][0] - t) < Math.abs(pts[best][0] - t)) best = i;
    setHov(best);
  };
  return (
    <section aria-label={`${alias} CO trend`} data-testid="co-chart" className="mt-8 border-t border-line pt-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="sr-only">{alias} CO, last {mins} minutes</h2>
          <p data-testid="co-now" className={p.last ? 'm-0 mt-1.5 text-[44px] font-bold leading-tight tracking-tight text-fg' : 'sr-only'}>{p.last ? `${p.last[1].toFixed(1)} ppm` : 'No CO readings yet'}</p>
        </div>
        {pts.length > 0 && (
          <p className="m-0 flex items-center gap-4 text-lg text-muted">
            <span>Peak <b className="ml-1 font-semibold text-fg">{peak.toFixed(0)}</b></span>
            <span aria-hidden="true" className="h-3 w-px bg-line" />
            <span>Avg <b className="ml-1 font-semibold text-fg">{avg.toFixed(0)}</b></span>
          </p>
        )}
      </div>
      <div className="relative mt-10 h-40 text-accent" onPointerMove={onMove} onPointerLeave={() => setHov(null)}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={`CO in ppm, last ${mins} minutes, with lines at ${limits.warn} and ${limits.danger} ppm`} className="h-full w-full">
          <line data-testid="line-warn" y1={p.yWarn} y2={p.yWarn} {...LINE} className="text-level-warning opacity-50" />
          <line data-testid="line-danger" y1={p.yDanger} y2={p.yDanger} {...LINE} className="text-red-400 opacity-50" />
          {p.segments.map((s, i) => {
            const q = s.split(' ');
            return (
              <g key={i}>
                <polygon points={`${s} ${q[q.length - 1].split(',')[0]},96 ${q[0].split(',')[0]},96`} fill="currentColor" opacity={0.08} />
                <polyline data-testid="co-line" points={s} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              </g>
            );
          })}
        </svg>
        {end && <span aria-hidden="true" className="pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-accent bg-surface" style={{ left: `${end[0]}%`, top: `${end[1]}%` }} />}
        {h && (
          <>
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-px bg-fg/20" style={{ left: `${hx}%` }} />
            <span aria-hidden="true" className="pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-fg bg-surface" style={{ left: `${hx}%`, top: `${yOf(h[1])}%` }} />
            <span aria-hidden="true" className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg border border-line bg-surface px-2.5 py-1 text-base font-semibold text-fg" style={{ left: `${Math.min(Math.max(hx, 14), 86)}%`, top: `${Math.max(yOf(h[1]) - 8, 0)}%` }}>{h[1].toFixed(1)} ppm · {ago === 0 ? 'now' : `${ago} min ago`}</span>
          </>
        )}
        <span className="pointer-events-none absolute right-1 -translate-y-full px-1 text-base font-medium text-muted" style={{ top: `${p.yDanger}%` }}>{limits.danger} ppm danger</span>
        <span className="pointer-events-none absolute right-1 -translate-y-full px-1 text-base font-medium text-level-warning" style={{ top: `${p.yWarn}%` }}>{limits.warn} ppm warning</span>
      </div>
      <p className="mt-2 flex justify-between text-base text-muted"><span>{mins} min ago</span><span>now</span></p>
      {unreliable && <p role="status" className="mt-1 text-lg font-semibold">CO unreliable: no new points on the line</p>}
    </section>
  );
}
