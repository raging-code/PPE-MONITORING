import { Suspense, lazy, useCallback, useState, type ReactNode } from 'react';
import ComponentGrid, { type GridProps } from './ComponentGrid.tsx';
import { Boundary } from './JacketView.tsx';
import ZoneLegend, { ZoneInfo } from './ZoneLegend.tsx';
import { hotspotStates } from '../jacket/hotspots.ts';
import { zoneStates, type ZoneId } from '../jacket/zones.ts';
import { canDraw, type ViewName } from '../jacket/placement.ts';
import { limitsFrom } from '../alerts/trend.ts';
import { levelView } from '../alerts/style.ts';
import { useLive } from '../store/live.ts';

// The jacket view of design 3.1 (ADR 0078, dots removed by S7-9/ADR 0079, Control Room look by S7-11/ADR 0081, stage by S7-12/ADR 0082): one hero card with the 3D coat in the middle,
// the CO gauge floating on it and the nine component tiles under it. The rows are always there, so every colour is also an icon and a word (3.6, 3.13); if the 3D part cannot
// draw (no WebGL, no model file, a lost context) it is replaced by one line and the rows and the gauge go on. The 3D code is loaded only when it is going to be used.
// The coat itself carries no state for now; a later change can put a purpose on it.
const Jacket3D = lazy(() => import('./Jacket3D.tsx'));
const RING = 2 * Math.PI * 50;
const TONE: Record<string, string> = { NORMAL: '#4ade80', WARNING: '#facc15', DANGER: '#f87171' };

// The CO number with a ring: the ring is the share of the danger limit. Colour is the level's, and the level's icon and word are written under the number.
// S7-12 (ADR 0082): a glass card that floats on the right of the 3D stage (below the stage on a narrow window).
function CoGauge({ node }: { node: GridProps['node'] }) {
  const consts = useLive((s) => s.constants), lim = limitsFrom(consts), lv = levelView(node.level);
  const co = node.co_validity === 'UNRELIABLE' ? null : node.co_ppm, unreliable = co === null;
  const share = co === null ? 0 : Math.min(Math.max(co / lim.danger, 0), 1);
  return (
    <section aria-label="Carbon monoxide" data-testid="co-gauge" className="flex items-center gap-4 rounded-2xl border-2 border-surface-3 bg-canvas p-4 xl:w-[13rem] xl:flex-col xl:gap-2 xl:text-center">
      <svg width="88" height="88" viewBox="0 0 120 120" role="img" aria-label={unreliable ? 'CO unreliable' : `CO ${Math.round(co ?? 0)} of ${lim.danger} ppm`} className="shrink-0">
        <circle cx="60" cy="60" r="50" fill="none" stroke="var(--color-surface-3)" strokeWidth="10" />
        <circle cx="60" cy="60" r="50" fill="none" stroke={TONE[node.level ?? ''] ?? '#6b7484'} strokeWidth="10" strokeLinecap="round" strokeDasharray={`${share * RING} ${RING}`} transform="rotate(-90 60 60)" />
        <circle cx="60" cy="10" r="4" fill="var(--color-fg)" />
      </svg>
      <div>
        <p className="m-0 text-sm font-bold uppercase tracking-wide text-fg/80">Carbon monoxide</p>
        <p className="m-0 mt-1 text-5xl font-extrabold leading-none tracking-tight text-fg">{co === null ? '?' : Math.round(co)}<span className="text-base font-bold text-fg/80"> ppm</span></p>
        <p className="mt-2 inline-flex items-center gap-1 rounded-lg bg-surface-3 px-2 py-1 text-sm font-extrabold text-fg"><span aria-hidden="true">{lv.icon} </span>{lv.word}</p>
        <p className="mt-2 text-sm font-semibold text-fg/70">Warning {lim.warn} · Danger {lim.danger}</p>
      </div>
    </section>
  );
}

// The stage: the jacket in the middle of the card, the CO gauge floating on its right, Front and Back at the bottom. The nine components follow under it.
export default function JacketPanel({ children, ...props }: GridProps & { children?: ReactNode }) {
  const [draw] = useState(canDraw), [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [view, setView] = useState<{ name: ViewName; n: number }>({ name: 'front', n: 0 });
  const [focus, setFocus] = useState<ZoneId | null>(null);
  const onReady = useCallback(() => setState('ready'), []);
  const onFail = useCallback((why: string) => { console.warn('3D jacket unavailable:', why); setState('failed'); }, []);
  const show = draw && state !== 'failed';
  const zones = zoneStates(hotspotStates(props.node, props.alerts, props.limits)), focusZone = zones.find((z) => z.id === focus) ?? null;
  // Pressing a box on the back turns the jacket round to it; Front and Back still work as before.
  const pick = (id: ZoneId | null) => {
    setFocus(id);
    const z = zones.find((x) => x.id === id);
    if (z) { const side: ViewName = z.spot.pos[2] < 0 ? 'back' : 'front'; setView((v) => (v.name === side ? v : { name: side, n: v.n + 1 })); }
  };
  return (
    <section aria-label="Jacket overview" className="space-y-4 rounded-card border-2 border-surface-3 bg-surface p-4 sm:p-5">
      {show ? (
        <section aria-label="3D jacket" data-testid="jacket3d" className="space-y-3">
          <div className="relative">
            <div role="img" aria-label="3D jacket" className="h-[20rem] w-full touch-none rounded-2xl border border-surface-3 bg-surface-2 xl:h-[27rem]">
              <Suspense fallback={<p role="status" className="p-4 text-base font-semibold">Loading 3D jacket…</p>}>
                <Boundary key={props.node.node_id} text="3D view unavailable">
                  <Jacket3D states={hotspotStates(props.node, props.alerts, props.limits)} focus={focus} onFocus={pick} view={view} onReady={onReady} onFail={onFail} />
                </Boundary>
              </Suspense>
            </div>
            <div className="mt-3 xl:absolute xl:right-4 xl:top-4 xl:mt-0"><CoGauge node={props.node} /></div>
            <ZoneLegend zones={zones} focus={focus} onFocus={pick} alias={props.node.alias} />
            {focusZone && <div className="mt-3 xl:absolute xl:left-4 xl:top-4 xl:mt-0"><ZoneInfo zone={focusZone} onClose={() => setFocus(null)} /></div>}
            <p className="m-0 mt-3 text-center text-sm font-semibold text-fg/70 xl:absolute xl:bottom-4 xl:left-1/2 xl:mt-0 xl:-translate-x-1/2">Drag to turn the jacket. Press a box for details.</p>
          </div>
        </section>
      ) : <CoGauge node={props.node} />}
      {!show && <ComponentGrid {...props} />}
      {draw && state === 'failed' && <p role="status" data-testid="jacket3d-fallback" className="mt-4 rounded-card border-2 border-dashed border-surface-3 bg-surface-2 p-3 text-base font-bold text-fg">3D view unavailable. The component rows show every state.</p>}
      {children}
    </section>
  );
}
