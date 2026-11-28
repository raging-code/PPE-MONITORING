import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import ComponentGrid, { type GridProps } from './ComponentGrid.tsx';
import { Boundary } from './JacketView.tsx';
import { hotspotStates, type HotspotId } from '../jacket/hotspots.ts';
import { canDraw, type ViewName } from '../jacket/placement.ts';

// The jacket view of design 3.1 (ADR 0078): the 3D jacket over the nine component rows. The rows are always there, so every colour is also an icon and a word (3.6, 3.13);
// if the 3D part cannot draw (no WebGL, no model file, a lost context) it is replaced by one line and the rows go on. The 3D code is loaded only when it is going to be used.
const Jacket3D = lazy(() => import('./Jacket3D.tsx'));
const FOCUS = '[&_li[data-focus=true]]:outline [&_li[data-focus=true]]:outline-4 [&_li[data-focus=true]]:outline-offset-2 [&_li[data-focus=true]]:outline-ink';

export default function JacketPanel(props: GridProps) {
  const [draw] = useState(canDraw), [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [focus, setFocus] = useState<HotspotId | null>(null), [view, setView] = useState<{ name: ViewName; n: number }>({ name: 'front', n: 0 });
  const box = useRef<HTMLDivElement>(null);
  const onReady = useCallback(() => setState('ready'), []);
  const onFail = useCallback((why: string) => { console.warn('3D jacket unavailable:', why); setState('failed'); }, []);
  // A hovered dot rings its row (and a row is the words for that dot).
  useEffect(() => {
    const root = box.current; if (!root) return;
    root.querySelectorAll('li[data-testid^="hs-"]').forEach((li) => li.setAttribute('data-focus', String(li.getAttribute('data-testid') === `hs-${focus}`)));
  });
  const show = draw && state !== 'failed';
  return (
    <div ref={box} className={`grid gap-4 ${FOCUS}`}>
      {show && (
        <section aria-label="3D jacket" data-testid="jacket3d" className="rounded-card border-2 border-card-border bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-xl font-bold">{props.node.alias} jacket</h2>
            <div className="flex gap-2" role="group" aria-label="Side of the jacket">
              {(['front', 'back'] as const).map((n) => (
                <button key={n} type="button" aria-pressed={view.name === n} onClick={() => setView((v) => ({ name: n, n: v.n + 1 }))}
                  className={`min-h-11 rounded-lg border-2 border-card-border px-4 text-base font-semibold ${view.name === n ? 'bg-ink text-white' : 'bg-white text-ink'}`}>{n === 'front' ? 'Front' : 'Back'}</button>
              ))}
            </div>
          </div>
          <div role="img" aria-label="3D jacket with the component states as dots; the same states are written in the rows below" className="h-[22rem] w-full touch-none rounded-lg bg-page">
            <Suspense fallback={<p role="status" className="p-4 text-base font-semibold">Loading 3D jacket…</p>}>
              <Boundary key={props.node.node_id} text="3D view unavailable">
                <Jacket3D states={hotspotStates(props.node, props.alerts, props.limits)} focus={focus} onFocus={setFocus} view={view} onReady={onReady} onFail={onFail} />
              </Boundary>
            </Suspense>
          </div>
          <p className="mt-2 text-sm text-stale-text">Drag to turn the jacket. A dot has the colour of its row below; hover or tap a dot to ring its row.</p>
        </section>
      )}
      {draw && state === 'failed' && <p role="status" data-testid="jacket3d-fallback" className="rounded-card border-2 border-dashed border-stale-text p-3 text-base font-semibold">3D view unavailable. The component rows below show every state.</p>}
      <ComponentGrid {...props} />
    </div>
  );
}
