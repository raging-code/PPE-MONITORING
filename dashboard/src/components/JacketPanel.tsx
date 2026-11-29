import { Suspense, lazy, useCallback, useState, type ReactNode } from 'react';
import ComponentGrid, { type GridProps } from './ComponentGrid.tsx';
import { Boundary } from './JacketView.tsx';
import ZoneLegend, { ZoneInfo } from './ZoneLegend.tsx';
import { hotspotStates } from '../jacket/hotspots.ts';
import { ZONES, zoneStates, type ZoneId } from '../jacket/zones.ts';
import { canDraw, type ViewName } from '../jacket/placement.ts';
import { limitsFrom } from '../alerts/trend.ts';
import { levelView } from '../alerts/style.ts';
import { useLive } from '../store/live.ts';
import { useWearers } from '../store/wearers.ts';

// The jacket view of design 3.1 (ADR 0078, dots removed by S7-9/ADR 0079, Control Room look by S7-11/ADR 0081, stage by S7-12/ADR 0082): one hero card with the 3D coat in the middle,
// the CO gauge floating on it and the nine component tiles under it. The rows are always there, so every colour is also an icon and a word (3.6, 3.13); if the 3D part cannot
// draw (no WebGL, no model file, a lost context) it is replaced by one line and the rows and the gauge go on. The 3D code is loaded only when it is going to be used.
// The coat itself carries no state for now; a later change can put a purpose on it.
const Jacket3D = lazy(() => import('./Jacket3D.tsx'));
const TONE: Record<string, string> = { NORMAL: '#4ade80', WARNING: '#facc15', DANGER: '#f87171' };

// The CO number with a ring: the ring is the share of the danger limit. Colour is the level's, and the level's icon and word are written under the number.
// S7-12 (ADR 0082): a glass card that floats on the right of the 3D stage (below the stage on a narrow window).
function CoGauge({ node }: { node: GridProps['node'] }) {
  const consts = useLive((s) => s.constants), lim = limitsFrom(consts), lv = levelView(node.level);
  const co = node.co_validity === 'UNRELIABLE' ? null : node.co_ppm, unreliable = co === null;
  return (
    <section aria-label="Carbon monoxide" data-testid="co-gauge" className="flex flex-col items-center gap-1 text-center xl:w-[19rem] xl:items-end xl:text-right">
      <p className="m-0 text-lg font-semibold text-muted">Carbon monoxide</p>
      <p role="img" aria-label={unreliable ? 'CO unreliable' : `CO ${Math.round(co ?? 0)} of ${lim.danger} ppm`} className="m-0 mt-1.5 text-[88px] font-extrabold leading-none tracking-[-0.035em] text-fg" style={node.level === 'WARNING' || node.level === 'DANGER' ? { color: TONE[node.level] } : undefined}>{co === null ? '?' : Math.round(co)}<span className="ml-1.5 text-[24px] font-semibold tracking-normal text-muted">ppm</span></p>
      <p className="mt-3.5 inline-flex w-fit items-center gap-1.5 rounded-full border border-line px-4 py-1.5 text-lg font-semibold text-fg/90">{lv.icon !== '•' && <span aria-hidden="true">{lv.icon} </span>}{lv.word}</p>
      <p className="m-0 mt-3 text-lg text-muted">Warning <b className="font-semibold text-fg">{lim.warn}</b> · Danger <b className="font-semibold text-fg">{lim.danger}</b></p>
    </section>
  );
}

// The top line of the card (Obsidian design): who wears this jacket on the left, the link state on the right.
function JacketHeader({ node }: { node: GridProps['node'] }) {
  const wearer = useWearers((s) => s.byNode[node.node_id]) ?? null, monitoring = useLive((s) => s.monitoringActive);
  const status = node.last_rx_ts !== null ? 'Connected' : monitoring ? 'Not connected' : 'Not connected & Not ready';
  return (
    <div data-testid="jacket-header" className="flex items-center justify-between gap-4 border-b border-line px-5 py-4 sm:px-7 sm:py-5">
      <div><p className="m-0 text-2xl font-bold tracking-tight text-fg">{node.alias}</p>{wearer && <p className="m-0 mt-1 text-lg text-muted">Worn by {wearer}</p>}</div>
      <p className="m-0 text-lg font-semibold text-muted">{status}</p>
    </div>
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
  const states = hotspotStates(props.node, props.alerts, props.limits), zones = zoneStates(states), focusZone = zones.find((z) => z.id === focus) ?? null;
  // Pressing a box on the back turns the jacket round to it. The handler is the same function on every render (it reads the fixed ZONES list), so the 3D scene is not re-rendered by it.
  const pick = useCallback((id: ZoneId | null) => {
    setFocus(id);
    const z = ZONES.find((x) => x.id === id);
    if (z) { const side: ViewName = z.pos[2] < 0 ? 'back' : 'front'; setView((v) => (v.name === side ? v : { name: side, n: v.n + 1 })); }
  }, []);
  return (
    <section aria-label="Jacket overview" className="rounded-3xl border border-line bg-surface">
      <JacketHeader node={props.node} />
      <div className="space-y-6 p-5 sm:p-7">
      {show ? (
        <section aria-label="3D jacket" data-testid="jacket3d" className="grid items-center gap-8 xl:grid-cols-[minmax(0,1fr)_auto] xl:gap-10">
          <div className="relative">
            <div role="img" aria-label="3D jacket" className="h-[19rem] w-full touch-none rounded-2xl xl:h-[22rem]">
              <Suspense fallback={<p role="status" className="p-4 text-base font-semibold">Loading 3D jacket…</p>}>
                <Boundary key={props.node.node_id} text="3D view unavailable">
                  <div className={`h-full w-full transition-opacity duration-700 ease-out motion-reduce:transition-none ${state === 'ready' ? 'opacity-100' : 'opacity-0'}`}>
                    <Jacket3D states={states} focus={focus} onFocus={pick} view={view} onReady={onReady} onFail={onFail} />
                  </div>
                </Boundary>
              </Suspense>
            </div>
            <ZoneLegend zones={zones} focus={focus} onFocus={pick} alias={props.node.alias} />
            {focusZone && <div className="enter mt-3 xl:absolute xl:left-4 xl:top-4 xl:mt-0"><ZoneInfo zone={focusZone} onClose={() => setFocus(null)} /></div>}
          </div>
          <CoGauge node={props.node} />
        </section>
      ) : <CoGauge node={props.node} />}
      {!show && <ComponentGrid {...props} />}
      {draw && state === 'failed' && <p role="status" data-testid="jacket3d-fallback" className="mt-4 rounded-card border-2 border-dashed border-surface-3 bg-surface-2 p-3 text-base font-bold text-fg">3D view unavailable. The component rows show every state.</p>}
      {children}
      </div>
    </section>
  );
}
