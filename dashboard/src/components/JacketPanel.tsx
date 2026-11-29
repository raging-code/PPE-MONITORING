import { Suspense, lazy, useCallback, useState } from 'react';
import ComponentGrid, { type GridProps } from './ComponentGrid.tsx';
import { Boundary } from './JacketView.tsx';
import { hotspotStates } from '../jacket/hotspots.ts';
import { canDraw, type ViewName } from '../jacket/placement.ts';
import { limitsFrom } from '../alerts/trend.ts';
import { levelView } from '../alerts/style.ts';
import { useLive } from '../store/live.ts';

// The jacket view of design 3.1 (ADR 0078, dots removed by S7-9/ADR 0079, Control Room look by S7-11/ADR 0081): one hero card with the nine component rows on the left,
// the 3D coat in the middle and the CO gauge on the right. The rows are always there, so every colour is also an icon and a word (3.6, 3.13); if the 3D part cannot
// draw (no WebGL, no model file, a lost context) it is replaced by one line and the rows and the gauge go on. The 3D code is loaded only when it is going to be used.
// The coat itself carries no state for now; a later change can put a purpose on it.
const Jacket3D = lazy(() => import('./Jacket3D.tsx'));
const noFocus = () => {};
const RING = 2 * Math.PI * 50;
const TONE: Record<string, string> = { NORMAL: '#4ade80', WARNING: '#facc15', DANGER: '#f87171' };

// The CO number with a ring: the ring is the share of the danger limit. Colour is the level's, and the level's icon and word are written under the number.
function CoGauge({ node }: { node: GridProps['node'] }) {
  const consts = useLive((s) => s.constants), lim = limitsFrom(consts), lv = levelView(node.level);
  const co = node.co_validity === 'UNRELIABLE' ? null : node.co_ppm, unreliable = co === null;
  const share = co === null ? 0 : Math.min(Math.max(co / lim.danger, 0), 1);
  return (
    <section aria-label="Carbon monoxide" data-testid="co-gauge" className="flex flex-col items-center gap-3 text-center">
      <svg width="132" height="132" viewBox="0 0 120 120" role="img" aria-label={unreliable ? 'CO unreliable' : `CO ${Math.round(co ?? 0)} of ${lim.danger} ppm`}>
        <circle cx="60" cy="60" r="50" fill="none" stroke="var(--color-line)" strokeWidth="12" />
        <circle cx="60" cy="60" r="50" fill="none" stroke={TONE[node.level ?? ''] ?? '#9aa6ba'} strokeWidth="12" strokeLinecap="round" strokeDasharray={`${share * RING} ${RING}`} transform="rotate(-90 60 60)" />
      </svg>
      <div>
        <p className="m-0 text-sm font-semibold text-dim">Carbon monoxide</p>
        <p className="m-0 text-5xl font-bold leading-none">{co === null ? '?' : Math.round(co)}<span className="text-lg font-semibold text-dim"> ppm</span></p>
        <p className="mt-2 text-base font-bold"><span aria-hidden="true">{lv.icon} </span>{lv.word}</p>
        <p className="mt-1 text-sm text-dim">Warning {lim.warn} · Danger {lim.danger}</p>
      </div>
    </section>
  );
}

export default function JacketPanel(props: GridProps) {
  const [draw] = useState(canDraw), [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [view, setView] = useState<{ name: ViewName; n: number }>({ name: 'front', n: 0 });
  const onReady = useCallback(() => setState('ready'), []);
  const onFail = useCallback((why: string) => { console.warn('3D jacket unavailable:', why); setState('failed'); }, []);
  const show = draw && state !== 'failed';
  return (
    <section aria-label="Jacket overview" className="rounded-card border border-line bg-surface p-5">
      <div className={show ? 'grid items-center gap-6 xl:grid-cols-[15rem_minmax(0,1fr)_11rem]' : 'grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_11rem]'}>
        <div className="order-2 xl:order-1"><ComponentGrid {...props} /></div>
        {show && (
          <section aria-label="3D jacket" data-testid="jacket3d" className="order-1 flex flex-col items-center gap-3 xl:order-2">
            <h2 className="m-0 text-xl font-bold">{props.node.alias} jacket</h2>
            <div role="img" aria-label="3D jacket" className="h-[26rem] w-full touch-none rounded-2xl bg-[radial-gradient(circle_at_50%_45%,#1d2940,#0f1623_70%)]">
              <Suspense fallback={<p role="status" className="p-4 text-base font-semibold">Loading 3D jacket…</p>}>
                <Boundary key={props.node.node_id} text="3D view unavailable">
                  <Jacket3D states={hotspotStates(props.node, props.alerts, props.limits)} focus={null} onFocus={noFocus} view={view} onReady={onReady} onFail={onFail} />
                </Boundary>
              </Suspense>
            </div>
            <div className="flex gap-2" role="group" aria-label="Side of the jacket">
              {(['front', 'back'] as const).map((n) => (
                <button key={n} type="button" aria-pressed={view.name === n} onClick={() => setView((v) => ({ name: n, n: v.n + 1 }))}
                  className={`min-h-11 rounded-lg border px-5 text-base font-semibold ${view.name === n ? 'border-accent bg-accent text-canvas' : 'border-slate-600 bg-surface-2 text-fg'}`}>{n === 'front' ? 'Front' : 'Back'}</button>
              ))}
            </div>
            <p className="m-0 text-sm text-dim">Drag to turn the jacket.</p>
          </section>
        )}
        <div className="order-3"><CoGauge node={props.node} /></div>
      </div>
      {draw && state === 'failed' && <p role="status" data-testid="jacket3d-fallback" className="mt-4 rounded-card border-2 border-dashed border-dim p-3 text-base font-semibold">3D view unavailable. The component rows show every state.</p>}
    </section>
  );
}
