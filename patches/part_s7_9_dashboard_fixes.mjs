// patches/part_s7_9_dashboard_fixes.mjs  (run from repo root: node patches/part_s7_9_dashboard_fixes.mjs [--dry] [--force])
// S7-9 (ADR 0079): four dashboard changes asked for after S7-8 (the 3D jacket).
//   1. No code change: seed-roster activates nodes 1 to 3; set-roster turns the extra two off (see docs/adr/0079.md).
//   2. The nine dots on the 3D jacket are removed; the coat itself still turns and still has Front/Back. placement.ts, hotspots.ts and
//      shared/hotspots.json are untouched, so the dots can come back from the same data when the 3D view gets its own purpose.
//   3. The sound bar gets a Mute button that asks to confirm, so a test session can be muted without pulling the plug on the browser siren for good.
//   4. Settings becomes a centered pop-up over a dimmed background, with a Close button (✕) at its top right, instead of sitting in the page flow.
import fs from 'node:fs';
import path from 'node:path';
const ROOT = process.cwd();
const DRY = process.argv.includes('--dry');
const FORCE = process.argv.includes('--force');
const plan = [];
const abs = (p) => path.join(ROOT, p);
const put = (p, content) => plan.push({ op: 'put', p, content });
const replace = (p, oldStr, newStr) => plan.push({ op: 'replace', p, oldStr, newStr });
const append = (p, text) => plan.push({ op: 'append', p, text });
function apply() {
  const state = new Map(), log = [];
  const get = (p) => state.has(p) ? state.get(p) : (fs.existsSync(abs(p)) ? fs.readFileSync(abs(p), 'utf8') : null);
  for (const s of plan) {
    const cur = get(s.p);
    if (s.op === 'put') {
      if (cur !== null && cur !== s.content && !FORCE) throw new Error(`EXISTS (use --force): ${s.p}`);
      log.push(`${cur === null ? 'create   ' : cur === s.content ? 'unchanged' : 'overwrite'} ${s.p}`);
      state.set(s.p, s.content);
    } else if (cur === null) {
      throw new Error(`MISSING file: ${s.p}`);
    } else if (s.op === 'replace') {
      const n = cur.split(s.oldStr).length - 1;
      if (cur.includes(s.newStr)) log.push(`skip      ${s.p} (already applied)`);
      else if (n === 1) { state.set(s.p, cur.replace(s.oldStr, () => s.newStr)); log.push(`edit      ${s.p}`); }
      else if (n === 0 && cur.includes(s.newStr)) log.push(`skip      ${s.p} (already applied)`);
      else throw new Error(`ANCHOR found ${n} times in ${s.p}: ${s.oldStr.slice(0, 60)}`);
    } else if (s.op === 'append') {
      if (cur.includes(s.text)) log.push(`skip      ${s.p} (already appended)`);
      else { state.set(s.p, cur + (cur.endsWith('\n') ? '' : '\n') + s.text); log.push(`append    ${s.p}`); }
    }
  }
  if (!DRY) for (const [p, c] of state) { fs.mkdirSync(path.dirname(abs(p)), { recursive: true }); fs.writeFileSync(abs(p), c); }
  console.log(log.join('\n'));
  console.log(DRY ? 'DRY RUN: nothing written' : `OK: ${state.size} file(s) written`);
}
try { await run(); apply(); } catch (e) { console.error('PATCH FAILED, nothing written:', e.message); process.exit(1); }

// ---- write only this part below ----
async function run() {
  const J3D = 'dashboard/src/components/Jacket3D.tsx';
  const JP = 'dashboard/src/components/JacketPanel.tsx';
  const GATE = 'dashboard/src/audio/gate.ts';
  const AUDIOBAR = 'dashboard/src/components/AudioBar.tsx';
  const TOPSTRIP = 'dashboard/src/components/TopStrip.tsx';
  const SETTINGS = 'dashboard/src/components/SettingsPanel.tsx';

  // ===== 2. Remove the nine dots from the 3D jacket =====
  // Jacket3D.tsx keeps the coat, the lights, the camera/OrbitControls and Front/Back; it drops the Dot component and every hotspot it drew.
  replace(J3D,
`import { useEffect, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { BackSide, type Group } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { HotspotId, HotspotState } from '../jacket/hotspots.ts';
import { loadJacket } from '../jacket/model.ts';
import { DOT_RADIUS, FOCUS_SCALE, FOV, OUTLINE, SPOTS, TARGET, TONE_COLOR, cameraAt, facing, fitDistance, lifted, type V3, type ViewName } from '../jacket/placement.ts';

// The 3D jacket (design 3.1, ADR 0078): Three.js through React Three Fiber. It draws only when something changes (a turn of the jacket, a new tone, a resize), so a
// screen left open for a whole shift does not keep the graphics card busy. Read-only: the dots show the same states the rows below say in words.
export interface SceneProps {
  states: HotspotState[]; focus: HotspotId | null; onFocus: (id: HotspotId | null) => void;
  view: { name: ViewName; n: number }; onReady: () => void; onFail: (why: string) => void;
}

function Dot({ s, focused, show, onFocus }: { s: HotspotState; focused: boolean; show: boolean; onFocus: (id: HotspotId | null) => void }) {
  const at = lifted(SPOTS[s.id]);
  if (!show) return null;
  return (
    <group position={at} scale={focused ? FOCUS_SCALE : 1}>
      <mesh onPointerOver={(e) => { e.stopPropagation(); onFocus(s.id); }} onPointerOut={() => onFocus(null)} onClick={(e) => { e.stopPropagation(); onFocus(s.id); }}>
        <sphereGeometry args={[DOT_RADIUS, 20, 14]} />
        <meshBasicMaterial color={TONE_COLOR[s.tone]} toneMapped={false} />
      </mesh>
      <mesh scale={1.3}>
        <sphereGeometry args={[DOT_RADIUS, 20, 14]} />
        <meshBasicMaterial color={OUTLINE[s.tone]} side={BackSide} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Scene({ states, focus, onFocus, view, onReady, onFail }: SceneProps) {`,
`import { useEffect, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import type { Group } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { HotspotId, HotspotState } from '../jacket/hotspots.ts';
import { loadJacket } from '../jacket/model.ts';
import { FOV, TARGET, cameraAt, fitDistance, type ViewName } from '../jacket/placement.ts';

// The 3D jacket (design 3.1, ADR 0078; the dots removed by S7-9, ADR 0079): Three.js through React Three Fiber. It draws only when something changes
// (a turn of the jacket, a resize), so a screen left open for a whole shift does not keep the graphics card busy. The coat itself carries no state yet;
// states, focus and onFocus stay in the props so the rows above (hover rings a row) and a future use of the coat do not need a second change here.
export interface SceneProps {
  states: HotspotState[]; focus: HotspotId | null; onFocus: (id: HotspotId | null) => void;
  view: { name: ViewName; n: number }; onReady: () => void; onFail: (why: string) => void;
}

function Scene({ view, onReady, onFail }: SceneProps) {`);
  replace(J3D,
`  const { camera, gl, invalidate, size } = useThree();
  const [model, setModel] = useState<Group | null>(null);
  const [cam, setCam] = useState<V3>([0, 25, 100]);
  const controls = useRef<OrbitControls | null>(null), last = useRef(-1);`,
`  const { camera, gl, invalidate, size } = useThree();
  const [model, setModel] = useState<Group | null>(null);
  const controls = useRef<OrbitControls | null>(null), last = useRef(-1);`);
  replace(J3D,
`    const changed = () => { setCam([camera.position.x, camera.position.y, camera.position.z]); invalidate(); };
    c.addEventListener('change', changed); controls.current = c;`,
`    const changed = () => invalidate();
    c.addEventListener('change', changed); controls.current = c;`);
  replace(J3D,
`    if (last.current !== view.n) { camera.position.set(p[0], p[1], p[2]); last.current = view.n; }
    camera.near = Math.max(1, d / 20); camera.far = d * 6; camera.updateProjectionMatrix(); c.minDistance = d * 0.5; c.maxDistance = d * 1.6; c.update();
    setCam([camera.position.x, camera.position.y, camera.position.z]); invalidate();
  }, [camera, invalidate, size.width, size.height, view.n, view.name]);
  useEffect(() => { invalidate(); }, [states, focus, model, invalidate]);

  return (
    <>
      <hemisphereLight args={['#ffffff', '#8a8a8a', 2.2]} />
      <directionalLight position={[30, 60, 90]} intensity={1.4} />
      <directionalLight position={[-30, 40, -90]} intensity={0.8} />
      {model && <primitive object={model} />}
      {model && states.map((s) => <Dot key={s.id} s={s} focused={focus === s.id} show={facing(SPOTS[s.id], cam)} onFocus={onFocus} />)}
    </>
  );
}`,
`    if (last.current !== view.n) { camera.position.set(p[0], p[1], p[2]); last.current = view.n; }
    camera.near = Math.max(1, d / 20); camera.far = d * 6; camera.updateProjectionMatrix(); c.minDistance = d * 0.5; c.maxDistance = d * 1.6; c.update();
    invalidate();
  }, [camera, invalidate, size.width, size.height, view.n, view.name]);
  useEffect(() => { invalidate(); }, [model, invalidate]);

  return (
    <>
      <hemisphereLight args={['#ffffff', '#8a8a8a', 2.2]} />
      <directionalLight position={[30, 60, 90]} intensity={1.4} />
      <directionalLight position={[-30, 40, -90]} intensity={0.8} />
      {model && <primitive object={model} />}
    </>
  );
}`);

  // JacketPanel.tsx: the "hover a dot rings its row" wiring and the focus state are no longer meaningful without dots; drop them and the caption line that described them.
  replace(JP,
`import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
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
    root.querySelectorAll('li[data-testid^="hs-"]').forEach((li) => li.setAttribute('data-focus', String(li.getAttribute('data-testid') === \`hs-\${focus}\`)));
  });
  const show = draw && state !== 'failed';
  return (
    <div ref={box} className={\`grid gap-4 \${FOCUS}\`}>`,
`import { Suspense, lazy, useCallback, useState } from 'react';
import ComponentGrid, { type GridProps } from './ComponentGrid.tsx';
import { Boundary } from './JacketView.tsx';
import { hotspotStates } from '../jacket/hotspots.ts';
import { canDraw, type ViewName } from '../jacket/placement.ts';

// The jacket view of design 3.1 (ADR 0078, dots removed by S7-9/ADR 0079): the 3D coat over the nine component rows. The rows are always there, so every
// colour is also an icon and a word (3.6, 3.13); if the 3D part cannot draw (no WebGL, no model file, a lost context) it is replaced by one line and the rows go on.
// The 3D code is loaded only when it is going to be used. The coat itself carries no state for now; a later change can put a purpose on it.
const Jacket3D = lazy(() => import('./Jacket3D.tsx'));
const noFocus = () => {};

export default function JacketPanel(props: GridProps) {
  const [draw] = useState(canDraw), [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [view, setView] = useState<{ name: ViewName; n: number }>({ name: 'front', n: 0 });
  const onReady = useCallback(() => setState('ready'), []);
  const onFail = useCallback((why: string) => { console.warn('3D jacket unavailable:', why); setState('failed'); }, []);
  const show = draw && state !== 'failed';
  return (
    <div className="grid gap-4">`);
  replace(JP,
`          <div role="img" aria-label="3D jacket with the component states as dots; the same states are written in the rows below" className="h-[22rem] w-full touch-none rounded-lg bg-page">
            <Suspense fallback={<p role="status" className="p-4 text-base font-semibold">Loading 3D jacket…</p>}>
              <Boundary key={props.node.node_id} text="3D view unavailable">
                <Jacket3D states={hotspotStates(props.node, props.alerts, props.limits)} focus={focus} onFocus={setFocus} view={view} onReady={onReady} onFail={onFail} />
              </Boundary>
            </Suspense>
          </div>`,
`          <div role="img" aria-label="3D jacket" className="h-[22rem] w-full touch-none rounded-lg bg-page">
            <Suspense fallback={<p role="status" className="p-4 text-base font-semibold">Loading 3D jacket…</p>}>
              <Boundary key={props.node.node_id} text="3D view unavailable">
                <Jacket3D states={hotspotStates(props.node, props.alerts, props.limits)} focus={null} onFocus={noFocus} view={view} onReady={onReady} onFail={onFail} />
              </Boundary>
            </Suspense>
          </div>`);
  replace(JP,
`          <p className="mt-2 text-sm text-stale-text">Drag to turn the jacket. A dot has the colour of its row below; hover or tap a dot to ring its row.</p>`,
`          <p className="mt-2 text-sm text-stale-text">Drag to turn the jacket.</p>`);

  // ===== 3. Mute, with a confirm step, on the sound bar =====
  // gate.ts: a `muted` flag next to `running`. mute() asks nothing itself (the confirm lives in the UI); unmute() clears it. Muting does not release the
  // audio-owner lock or stop Start monitoring: the browser siren is still unlocked, it is just told to stay quiet, the same way the host alarm is unaffected.
  replace(GATE,
`export interface GateState { tested: boolean; started: boolean; owner: Owner; running: boolean; wakeLost: boolean; hiddenReturn: boolean; msg: string | null }
export const gateStore = createStore<GateState>(() => ({ tested: false, started: false, owner: 'none', running: false, wakeLost: false, hiddenReturn: false, msg: null }));

export type SirenView = 'locked' | 'on' | 'off' | 'other';
export const sirenView = (g: GateState): SirenView => (!g.started ? 'locked' : g.owner === 'other' ? 'other' : g.owner === 'me' && g.running ? 'on' : 'off');`,
`export interface GateState { tested: boolean; started: boolean; owner: Owner; running: boolean; wakeLost: boolean; hiddenReturn: boolean; msg: string | null; muted: boolean }
export const gateStore = createStore<GateState>(() => ({ tested: false, started: false, owner: 'none', running: false, wakeLost: false, hiddenReturn: false, msg: null, muted: false }));

// S7-9 (ADR 0079): 'muted' is shown only once the siren would otherwise be on, so a quiet screen before Start monitoring never says "Muted".
export type SirenView = 'locked' | 'on' | 'off' | 'other' | 'muted';
export const sirenView = (g: GateState): SirenView => (!g.started ? 'locked' : g.owner === 'other' ? 'other' : g.owner !== 'me' || !g.running ? 'off' : g.muted ? 'muted' : 'on');`);
  replace(GATE,
`  const sync = () => {
    store.setState({ running: !!ctx && (ctx.state === undefined || ctx.state === 'running') });
    const g = store.getState();
    audio.setState({ ctx, unlocked: g.started && g.owner === 'me' && g.running });
  };`,
`  const sync = () => {
    store.setState({ running: !!ctx && (ctx.state === undefined || ctx.state === 'running') });
    const g = store.getState();
    audio.setState({ ctx, unlocked: g.started && g.owner === 'me' && g.running && !g.muted });
  };`);
  replace(GATE,
`    // The SIREN OFF click: resume the audio clock and, if the old owner closed, take the siren over.
    async enable(): Promise<void> {
      try { await ctx?.resume?.(); } catch { /* still off */ }
      if (store.getState().owner === 'lost') set({ owner: 'me' });
      sync();
    },`,
`    // The SIREN OFF click: resume the audio clock and, if the old owner closed, take the siren over.
    async enable(): Promise<void> {
      try { await ctx?.resume?.(); } catch { /* still off */ }
      if (store.getState().owner === 'lost') set({ owner: 'me' });
      sync();
    },
    // S7-9 (ADR 0079): Mute stops the browser siren sounding, for testing or a quiet moment, without giving up the audio-owner lock or ending Start monitoring.
    // The UI asks to confirm before calling this; the gate itself does not ask, so it stays testable without a dialog.
    mute(): void { set({ muted: true }); sync(); },
    unmute(): void { set({ muted: false }); sync(); },`);

  // AudioBar.tsx: a Mute button while the siren is on, a confirm step, and an Unmute button plus "Muted" notice while it is muted.
  replace(AUDIOBAR,
`      {view === 'on' && <p className="font-semibold">Siren ON</p>}
      {view === 'off' && <button type="button" className={btn} onClick={() => void gate.enable()}>SIREN OFF: click to enable</button>}`,
`      {view === 'on' && <SirenOn gate={gate} />}
      {view === 'muted' && (
        <p className="flex items-center gap-3 font-semibold">Siren muted<button type="button" className={btn} onClick={() => gate.unmute()}>Unmute</button></p>
      )}
      {view === 'off' && <button type="button" className={btn} onClick={() => void gate.enable()}>SIREN OFF: click to enable</button>}`);
  replace(AUDIOBAR,
`const btn = 'min-h-11 rounded-lg bg-slate-900 px-4 text-base font-bold text-white disabled:opacity-50';`,
`const btn = 'min-h-11 rounded-lg bg-slate-900 px-4 text-base font-bold text-white disabled:opacity-50';

// S7-9 (ADR 0079): Mute asks to confirm first, so a stray click while testing does not silence a real alarm by accident.
function SirenOn({ gate }: { gate: Gate }) {
  const [asking, setAsking] = useState(false);
  if (asking) {
    return (
      <span role="group" aria-label="Confirm mute" className="flex flex-wrap items-center gap-2 font-semibold">
        Mute the siren? It stays muted until you unmute it.
        <button type="button" className={btn} onClick={() => { gate.mute(); setAsking(false); }}>Yes, mute</button>
        <button type="button" className={btn} onClick={() => setAsking(false)}>Cancel</button>
      </span>
    );
  }
  return (
    <span className="flex items-center gap-3 font-semibold">Siren ON<button type="button" className={btn} onClick={() => setAsking(true)}>Mute</button></span>
  );
}`);
  replace(AUDIOBAR,
`import type { ReactNode } from 'react';
import { useStore } from 'zustand';
import { sirenView, type Gate } from '../audio/gate.ts';`,
`import { useState, type ReactNode } from 'react';
import { useStore } from 'zustand';
import { sirenView, type Gate } from '../audio/gate.ts';`);

  // ===== 4. Settings as a centered pop-up over a dimmed, blurred background, with a ✕ close button top right =====
  replace(SETTINGS,
`  return (
    <section aria-label="Settings" className="max-h-[60dvh] space-y-3 overflow-y-auto border-b-2 border-card-border bg-white p-3">
      <div className="flex items-center justify-between"><h2 className="text-xl font-bold">Settings</h2><button type="button" className={BTN} onClick={onClose}>Close settings</button></div>`,
`  return (
    // S7-9 (ADR 0079): a centered pop-up over the rest of the page (dimmed and blurred), not a strip in normal flow, so Settings no longer pushes the readings down.
    <div role="presentation" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <section aria-label="Settings" className="max-h-[85dvh] w-full max-w-3xl space-y-3 overflow-y-auto rounded-card border-2 border-card-border bg-white p-3 shadow-lg">
      <div className="flex items-center justify-between"><h2 className="text-xl font-bold">Settings</h2>
        <button type="button" aria-label="Close settings" className="flex size-11 items-center justify-center rounded-lg border-2 border-card-border text-xl font-bold text-ink" onClick={onClose}>✕</button>
      </div>`);
  replace(SETTINGS,
`        </>
      )}
    </section>
  );
}`,
`        </>
      )}
    </section>
    </div>
  );
}`);

  // ===== Docs =====
  put('docs/adr/0079.md', `# ADR 0079: Four dashboard fixes after the 3D jacket (S7-9)

Status: Accepted (operator request, 2026-11-29).

Design: Rev 3.45 stays frozen. This amends ADR 0078 (decision B stays; decision A is narrowed) and adds a Mute control and a Settings pop-up that design 3.1 and 3.7 did not describe. No endpoint, migration, wire message or settings key.

## 1. Only one jacket on the roster

Not a code change. \`seed-roster\` activates nodes 1 to 3 so the CLI and the simulator have three to use; a site monitoring one jacket should turn the other two off once, after seeding and before the first shift:

\`\`\`
python -m ppe_host.cli set-roster --node 2 --active 0
python -m ppe_host.cli set-roster --node 3 --active 0
\`\`\`

The dashboard already shows only active roster nodes (P22b), in "Who wears each jacket today?", in Settings and on the live screen, so this alone takes it from three pickers to one. Restart the host afterwards, because the roster loads at start-up.

## 2. The nine dots removed from the 3D jacket

Decision A of ADR 0078 is narrowed: the jacket view is still the 3D coat over the nine component rows, but the coat carries no dots or hover-to-ring-a-row behaviour. The operator plans a different purpose for the coat and did not want the placeholder dots in the way of it.

\`dashboard/src/jacket/placement.ts\`, \`dashboard/src/jacket/hotspots.ts\` and \`shared/hotspots.json\` (decision B) are untouched: the nine positions, normals and states are still computed, just not drawn, so a later change can put them back, or something else, on the same data without re-deriving anything. \`Jacket3D.tsx\` keeps the model, the lights, OrbitControls and the Front/Back camera switch; \`JacketPanel.tsx\` keeps the Front/Back buttons and the loading and fallback states of ADR 0078 decision C unchanged.

## 3. Mute, with a confirm step

The sound bar's "Siren ON" state gets a Mute button. It asks to confirm (a stray click while testing a jacket should not silence a real alarm by accident) and, once muted, shows "Siren muted" with an Unmute button. Muting does not release the audio-owner Web Lock, end Start monitoring, or touch the host's own alarm: it only stops this tab's browser siren from sounding, the same way "SIREN OFF" already could happen on its own (the browser suspending audio) without anything else changing. \`gate.ts\` gets \`muted\` on \`GateState\` and \`mute()\`/\`unmute()\`; \`sirenView\` gets a fifth value, \`'muted'\`, between \`'on'\` and \`'off'\`. The gate itself does not ask to confirm; \`AudioBar.tsx\` does, so the gate stays testable without a dialog.

## 4. Settings as a pop-up

Settings now opens as a centered pop-up over a dimmed, blurred background (click outside, or the ✕ at the top right, to close) instead of a strip in the page's normal flow. Sessions, End shift and the other panels opened from the top strip are unchanged; only Settings, the one the operator asked about, moves. The panel's own scrolling (capped height, its own scrollbar) is unchanged, just now inside the pop-up frame.

## Not changed

\`shared/hotspots.json\`, \`dashboard/src/jacket/placement.ts\`, \`dashboard/src/jacket/hotspots.ts\`, the host, any migration, any wire message, \`CODING_GUIDE\` and \`s03-1\` (left alone as in ADR 0078, to avoid doc_lint).
`);

  append('docs/PROGRESS.md', `- Part S7-9 done (ADR 0079; four dashboard fixes after the 3D jacket, dashboard only): the dots and hover-to-ring-a-row removed from the 3D jacket (Jacket3D.tsx, JacketPanel.tsx); placement.ts, hotspots.ts and shared/hotspots.json untouched. gate.ts gets muted/mute()/unmute() and a fifth sirenView value 'muted'; AudioBar.tsx adds a Mute button on Siren ON that asks to confirm, and an Unmute button while muted. SettingsPanel now opens as a centered pop-up over a dimmed, blurred background with a ✕ close button (click outside also closes); Sessions and the other top-strip panels are unchanged. The three-jacket roster from seed-roster is not a code issue: set-roster --node N --active 0 turns off the two not in use (documented in the ADR, not a patch). No endpoint, migration, wire message or settings key. Tests not run here (no Node network in this sandbox): npm run typecheck, npx biome lint ., npx vitest run.
`);
}
