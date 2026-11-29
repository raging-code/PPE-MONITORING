// patch-perf-3d.mjs
// Smoother, more responsive dashboard, mostly the 3D jacket. No look changes, no data changes.
//
//  1. Hover no longer tests the 810,000 triangles of the coat (the main cause of the lag).
//     dashboard/src/components/Jacket3D.tsx: the coat had pointer handlers only so it could hide the markers behind it. That made the browser
//     test every triangle of the coat on EVERY mouse move, over the canvas and while turning it. The coat now has no handlers and no ray test; a marker
//     ignores the pointer when its side of the jacket faces away from the camera (the same facing() the dots always used), so nothing behaves differently.
//  2. Turning the jacket glides: damping (it coasts to a stop) and a 0.6 s turn when a box on the other side is pressed (Front/Back used to jump).
//     Both are off when the system asks for reduced motion.
//     dashboard/src/jacket/placement.ts: turnFrom / turnAt / ease (pure maths, tested in the new tests/jacket3d_turn.test.ts).
//  3. Lighter drawing while you turn it: on a high-density screen the picture is drawn at a lower density during the drag and sharp again on release.
//     The graphics card is asked for 'high-performance' and the unused stencil buffer is dropped.
//  4. The 3D scene is no longer touched by every new reading. Jacket3D is memoised (it re-renders only when a zone state, the focus or the view changes),
//     its Canvas settings are constants (no re-configuring of the canvas on each render), and JacketPanel computes the hotspot states once and keeps
//     the press handler stable. Markers that are fine and not pointed at are still invisible, as before.
//  5. The jacket loads in the background right after the page starts (idle time), not only when the Dashboard first draws, so it is usually
//     ready when you get there. dashboard/src/main.tsx. Nothing is fetched on a browser that cannot draw WebGL.
//
// Not changed: jacket_model.glb (its hash and the marker positions are tested), the host, the data flow, the styles.
//
// Usage: put this file in the repo root (PPE-MONITORING-main/, next to dashboard/) and run
//     node patch-perf-3d.mjs --check     (report only, writes nothing)
//     node patch-perf-3d.mjs             (apply)
// Safe to run twice. Nothing is written unless every file matches what the patch expects. CRLF is kept.
// Backups of every changed file go to .patch-backups/perf-3d/ (one folder, delete it when you are happy).
import fs from 'node:fs';
import path from 'node:path';

const CHECK = process.argv.includes('--check');
const root = ['.', '..'].find((r) => fs.existsSync(path.join(r, 'dashboard', 'src', 'components', 'Jacket3D.tsx')));
if (root === undefined) { console.error('✖ Cannot find dashboard/src/components/Jacket3D.tsx. Run this from the repo root (the folder that contains dashboard/).'); process.exit(1); }
const P = (...a) => path.join(root, ...a);

class Miss extends Error {}
// Replace `a` by `b`; `a` must occur exactly once.
const rep = (s, a, b, what) => {
  const n = s.split(a).length - 1;
  if (n !== 1) throw new Miss(`${what ?? a.slice(0, 70)}: expected 1 match, found ${n}`);
  return s.replace(a, () => b);
};

/* ------------------------------------------------------------------ 1. placement.ts: the pure maths of a turn */
const placement = (s) => rep(s,
`export const cameraAt = (view: ViewName, dist: number): V3 => [TARGET[0], TARGET[1], TARGET[2] + (view === 'front' ? dist : -dist)];`,
`export const cameraAt = (view: ViewName, dist: number): V3 => [TARGET[0], TARGET[1], TARGET[2] + (view === 'front' ? dist : -dist)];

/** Where a turn of the camera to a side of the jacket starts: the angle round the target, the distance from it on the floor plane and the height.
 *  It goes the short way round; exactly opposite (Front to Back) always turns the same way. */
export interface Turn { a0: number; da: number; r0: number; y0: number }
export function turnFrom(cam: V3, view: ViewName): Turn {
  const a0 = Math.atan2(cam[0] - TARGET[0], cam[2] - TARGET[2]), a1 = view === 'front' ? 0 : Math.PI;
  let da = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
  if (Math.abs(da) > Math.PI - 0.01) da = Math.PI;
  return { a0, da, r0: Math.hypot(cam[0] - TARGET[0], cam[2] - TARGET[2]), y0: cam[1] };
}
/** Slow at both ends: 0 gives 0, 1 gives 1, anything outside is held at the ends. */
export const ease = (k: number): number => { const t = Math.min(1, Math.max(0, k)); return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; };
/** The camera at progress k (0 to 1) of a turn that ends at \`end\` (cameraAt for the side, at the fit distance). At k = 1 it is exactly \`end\`. */
export function turnAt(t: Turn, end: V3, k: number): V3 {
  if (k >= 1) return end;
  const e = ease(k), r1 = Math.hypot(end[0] - TARGET[0], end[2] - TARGET[2]), ang = t.a0 + t.da * e, r = t.r0 + (r1 - t.r0) * e;
  return [TARGET[0] + r * Math.sin(ang), t.y0 + (end[1] - t.y0) * e, TARGET[2] + r * Math.cos(ang)];
}`, 'placement: turn maths');

/* ------------------------------------------------------------------ 2. Jacket3D.tsx */
const jacket3d = (s) => {
  s = rep(s, `import { useEffect, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import type { Group } from 'three';`,
`import { memo, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import type { Group, Object3D, WebGLRendererParameters } from 'three';`, 'Jacket3D: imports');
  s = rep(s, `import { FOV, TARGET, cameraAt, fitDistance, lifted, type ViewName } from '../jacket/placement.ts';`,
`import { FOV, TARGET, cameraAt, facing, fitDistance, lifted, turnAt, turnFrom, type Turn, type ViewName } from '../jacket/placement.ts';`, 'Jacket3D: placement import');

  // Header comment: say what changed, so the next reader does not put the handlers back.
  s = rep(s, `export interface SceneProps {
  states: HotspotState[]; focus: ZoneId | null; onFocus: (id: ZoneId | null) => void;
  view: { name: ViewName; n: number }; onReady: () => void; onFail: (why: string) => void;
}`,
`export interface SceneProps {
  states: HotspotState[]; focus: ZoneId | null; onFocus: (id: ZoneId | null) => void;
  view: { name: ViewName; n: number }; onReady: () => void; onFail: (why: string) => void;
}
// Speed (perf-3d): the coat has about 810,000 triangles. It carries NO pointer handlers and no ray test, because three.js would test every triangle on each mouse move.
// A marker on the far side is ignored by its own facing() check instead. The Canvas settings are constants so the canvas is not configured again by every render,
// and the scene is memoised below: a new reading that changes no zone does not touch it.
const NO_HIT = (): void => undefined;
const DPR: [number, number] = [1, 2];
const CAMERA = { fov: FOV, position: [0, 25, 100] as [number, number, number] };
const GL: WebGLRendererParameters = { antialias: true, powerPreference: 'high-performance', stencil: false };
const STYLE = { touchAction: 'none' } as const;
const TURN_MS = 600; // a turn to the other side of the jacket
const DRAG_SHARP = 0.65; // while turning by hand, draw at this share of the screen's pixel density (never below 1)`, 'Jacket3D: constants');

  // Marker: ignore the pointer when its side faces away (the coat no longer does that for it).
  s = rep(s, `const { gl } = useThree(), [hot, setHot] = useState(false), c = ZONE_LOOK[z.tone].color;`,
`const { gl, camera } = useThree(), [hot, setHot] = useState(false), c = ZONE_LOOK[z.tone].color;
  const seen = () => facing(z.spot, [camera.position.x, camera.position.y, camera.position.z]); // a marker on the far side of the coat cannot be pointed at`, 'Marker: camera');
  s = rep(s, `const click = (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (e.delta > 4) return;`,
`const click = (e: ThreeEvent<MouseEvent>) => { if (!seen()) return; e.stopPropagation(); if (e.delta > 4) return;`, 'Marker: click');
  s = rep(s, `const over = (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); setHot(true);`,
`const over = (e: ThreeEvent<PointerEvent>) => { if (!seen()) return; e.stopPropagation(); setHot(true);`, 'Marker: over');

  // Scene: refs, the frame step, damping, lower density while dragging.
  s = rep(s, `const { camera, gl, invalidate, size } = useThree();`, `const { camera, gl, invalidate, size, setDpr } = useThree();`, 'Scene: useThree');
  s = rep(s, `const controls = useRef<OrbitControls | null>(null), last = useRef(-1);`,
`const controls = useRef<OrbitControls | null>(null), last = useRef(-1);
  const anim = useRef<{ t0: number; name: ViewName; from: Turn } | null>(null), fit = useRef(100), still = useRef(false);`, 'Scene: refs');
  s = rep(s, `c.target.set(TARGET[0], TARGET[1], TARGET[2]); c.enablePan = false; c.enableDamping = false;`,
`const calm = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches; // reduced motion: no coasting, no glide
    still.current = calm;
    c.target.set(TARGET[0], TARGET[1], TARGET[2]); c.enablePan = false; c.enableDamping = !calm; c.dampingFactor = 0.12;`, 'Scene: damping');
  s = rep(s, `    const changed = () => invalidate();
    c.addEventListener('change', changed); controls.current = c;`,
`    // While the jacket is turned by hand the picture is drawn at a lower density (a high-density screen has up to four times the pixels); full sharpness returns on release.
    let down = false, rest = 0;
    const begin = () => { down = true; anim.current = null; };
    const finish = () => { down = false; if (rest > 0) { const d = rest; rest = 0; setDpr(d); invalidate(); } };
    const changed = () => { if (down && rest === 0) { const d = gl.getPixelRatio(); if (d > 1) { rest = d; setDpr(Math.max(1, d * DRAG_SHARP)); } } invalidate(); };
    const el = gl.domElement; // the pointer, not the controls' start/end events: those also fire on every notch of the mouse wheel
    c.addEventListener('change', changed); el.addEventListener('pointerdown', begin); el.addEventListener('pointerup', finish); el.addEventListener('pointercancel', finish); controls.current = c;`, 'Scene: drag density');
  s = rep(s, `return () => { c.removeEventListener('change', changed); c.dispose(); controls.current = null; gl.domElement.removeEventListener('webglcontextlost', lost); };
  }, [camera, gl, invalidate, onFail]);`,
`return () => { c.removeEventListener('change', changed); el.removeEventListener('pointerdown', begin); el.removeEventListener('pointerup', finish); el.removeEventListener('pointercancel', finish); if (rest > 0) setDpr(rest); c.dispose(); controls.current = null; gl.domElement.removeEventListener('webglcontextlost', lost); };
  }, [camera, gl, invalidate, onFail, setDpr]);`, 'Scene: cleanup');
  s = rep(s, `    if (last.current !== view.n) { camera.position.set(p[0], p[1], p[2]); last.current = view.n; }`,
`    fit.current = d;
    if (last.current !== view.n) {
      // The first time the camera is put in place; later, another side is reached by a short turn (at once when the system asks for reduced motion).
      if (last.current < 0 || still.current) { camera.position.set(p[0], p[1], p[2]); anim.current = null; }
      else anim.current = { t0: performance.now(), name: view.name, from: turnFrom([camera.position.x, camera.position.y, camera.position.z], view.name) };
      last.current = view.n;
    }`, 'Scene: view change');
  s = rep(s, `  useEffect(() => { invalidate(); }, [model, invalidate]);`,
`  useEffect(() => { model?.traverse((o: Object3D) => { o.raycast = NO_HIT; }); invalidate(); }, [model, invalidate]); // belt and braces: the coat is never ray-tested
  // One step per drawn frame: the glide to the other side, and the controls' own update (needed for the coasting). A frame is asked for again only while something still moves.
  useFrame(() => {
    const c = controls.current; if (!c) return;
    const a = anim.current;
    if (a) {
      const k = (performance.now() - a.t0) / TURN_MS, p = turnAt(a.from, cameraAt(a.name, fit.current), k);
      camera.position.set(p[0], p[1], p[2]);
      if (k >= 1) anim.current = null;
      invalidate();
    }
    c.update();
  });`, 'Scene: frame step');
  s = rep(s, `{model && <primitive object={model} onClick={(e: ThreeEvent<MouseEvent>) => e.stopPropagation()} onPointerOver={(e: ThreeEvent<PointerEvent>) => e.stopPropagation()} />}`,
`{model && <primitive object={model} />}`, 'Scene: coat without handlers');

  // Canvas and memo.
  s = rep(s, `export default function Jacket3D(props: SceneProps) {
  return (
    <Canvas frameloop="demand" dpr={[1, 2]} camera={{ fov: FOV, position: [0, 25, 100] }} gl={{ antialias: true }} style={{ touchAction: 'none' }}>`,
`// The scene only needs to change when a zone's tone or word changes, the focus or the view; every other new reading leaves it alone.
const sameStates = (a: HotspotState[], b: HotspotState[]) => a.length === b.length && a.every((x, i) => x.id === b[i].id && x.tone === b[i].tone && x.word === b[i].word);
const same = (a: SceneProps, b: SceneProps) => a.focus === b.focus && a.view === b.view && a.onFocus === b.onFocus && a.onReady === b.onReady && a.onFail === b.onFail && sameStates(a.states, b.states);

function Jacket3D(props: SceneProps) {
  return (
    <Canvas frameloop="demand" dpr={DPR} camera={CAMERA} gl={GL} style={STYLE}>`, 'Canvas');
  return `${s.trimEnd()}\n\nexport default memo(Jacket3D, same);\n`;
};

/* ------------------------------------------------------------------ 3. JacketPanel.tsx */
const panel = (s) => {
  s = rep(s, `import { zoneStates, type ZoneId } from '../jacket/zones.ts';`, `import { ZONES, zoneStates, type ZoneId } from '../jacket/zones.ts';`, 'Panel: import');
  s = rep(s, `  const zones = zoneStates(hotspotStates(props.node, props.alerts, props.limits)), focusZone = zones.find((z) => z.id === focus) ?? null;
  // Pressing a box on the back turns the jacket round to it; Front and Back still work as before.
  const pick = (id: ZoneId | null) => {
    setFocus(id);
    const z = zones.find((x) => x.id === id);
    if (z) { const side: ViewName = z.spot.pos[2] < 0 ? 'back' : 'front'; setView((v) => (v.name === side ? v : { name: side, n: v.n + 1 })); }
  };`,
`  const states = hotspotStates(props.node, props.alerts, props.limits), zones = zoneStates(states), focusZone = zones.find((z) => z.id === focus) ?? null;
  // Pressing a box on the back turns the jacket round to it. The handler is the same function on every render (it reads the fixed ZONES list), so the 3D scene is not re-rendered by it.
  const pick = useCallback((id: ZoneId | null) => {
    setFocus(id);
    const z = ZONES.find((x) => x.id === id);
    if (z) { const side: ViewName = z.pos[2] < 0 ? 'back' : 'front'; setView((v) => (v.name === side ? v : { name: side, n: v.n + 1 })); }
  }, []);`, 'Panel: pick');
  s = rep(s, `<Jacket3D states={hotspotStates(props.node, props.alerts, props.limits)} focus={focus}`, `<Jacket3D states={states} focus={focus}`, 'Panel: states prop');
  return s;
};

/* ------------------------------------------------------------------ 4. main.tsx: load the jacket in the background */
const main = (s) => {
  s = rep(s, `import App from './App.tsx';`, `import App from './App.tsx';\nimport { canDraw } from './jacket/placement.ts';`, 'main: import');
  return `${s.trimEnd()}

// Perf-3d: while the browser is idle, fetch the 3D code and the jacket file, so the Dashboard usually finds them ready. loadJacket() keeps its promise, so the 3D view
// reuses this very download. Nothing happens in a browser that cannot draw WebGL, and a failure here is silent (the 3D view reports its own).
if (canDraw()) {
  const warm = () => {
    import('./components/Jacket3D.tsx').catch(() => undefined);
    import('./jacket/model.ts').then((m) => m.loadJacket()).catch(() => undefined);
  };
  if ('requestIdleCallback' in window) window.requestIdleCallback(warm, { timeout: 3000 }); else setTimeout(warm, 500);
}
`;
};

/* ------------------------------------------------------------------ 5. the new test */
const TURN_TEST = `// Requirements: REQ-UI-005
import { describe, it, expect } from 'vitest';
import { TARGET, cameraAt, ease, turnAt, turnFrom } from '../src/jacket/placement.ts';

describe('the glide of the camera to the other side of the jacket (perf-3d)', () => {
  it('eases in and out: 0 gives 0, 1 gives 1, never backwards, held at the ends', () => {
    expect(ease(0)).toBe(0); expect(ease(1)).toBe(1); expect(ease(-3)).toBe(0); expect(ease(9)).toBe(1); expect(ease(0.5)).toBeCloseTo(0.5, 10);
    let prev = 0; for (let i = 1; i <= 100; i++) { const v = ease(i / 100); expect(v).toBeGreaterThanOrEqual(prev); prev = v; }
  });
  it('turns Front to Back through the side of the jacket, at the same height, and ends exactly behind it', () => {
    const start = cameraAt('front', 100), end = cameraAt('back', 100), t = turnFrom(start, 'back');
    expect(Math.abs(t.da)).toBeCloseTo(Math.PI, 6);
    const first = turnAt(t, end, 0), mid = turnAt(t, end, 0.5), last = turnAt(t, end, 1);
    first.forEach((v, i) => expect(v).toBeCloseTo(start[i], 6));
    expect(Math.abs(mid[0] - TARGET[0])).toBeCloseTo(100, 6); expect(mid[2]).toBeCloseTo(TARGET[2], 6); expect(mid[1]).toBeCloseTo(TARGET[1], 6);
    expect(last).toEqual(end);
  });
  it('turns Back to Front the same way, and keeps a steady distance when it starts and ends at the same distance', () => {
    const t = turnFrom(cameraAt('back', 80), 'front'), end = cameraAt('front', 80);
    for (const k of [0, 0.25, 0.5, 0.75]) { const p = turnAt(t, end, k); expect(Math.hypot(p[0] - TARGET[0], p[2] - TARGET[2])).toBeCloseTo(80, 6); }
    expect(turnAt(t, end, 1)).toEqual(end);
  });
  it('goes the short way round from a camera that was turned by hand', () => {
    const a = (deg: number) => (deg * Math.PI) / 180, at = (deg: number): [number, number, number] => [TARGET[0] + 90 * Math.sin(a(deg)), 31, TARGET[2] + 90 * Math.cos(a(deg))];
    expect(turnFrom(at(60), 'front').da).toBeCloseTo(-a(60), 6);
    expect(turnFrom(at(-60), 'front').da).toBeCloseTo(a(60), 6);
    expect(turnFrom(at(150), 'back').da).toBeCloseTo(a(30), 6);
    expect(turnFrom(at(0), 'front').da).toBeCloseTo(0, 10);
    const t = turnFrom(at(60), 'front'), p = turnAt(t, cameraAt('front', 100), 0.3); expect(p[1]).toBeGreaterThan(25); expect(p[1]).toBeLessThan(31); // the height eases from 31 to the target's 25
  });
});
`;

/* ------------------------------------------------------------------ run */
const edits = [
  ['dashboard/src/jacket/placement.ts', placement, (t) => t.includes('export function turnFrom')],
  ['dashboard/src/components/Jacket3D.tsx', jacket3d, (t) => t.includes('export default memo(Jacket3D, same)')],
  ['dashboard/src/components/JacketPanel.tsx', panel, (t) => t.includes('ZONES.find((x) => x.id === id)')],
  ['dashboard/src/main.tsx', main, (t) => t.includes('Perf-3d:')],
];
const newFiles = [['dashboard/tests/jacket3d_turn.test.ts', TURN_TEST]];

const plan = []; let bad = 0;
for (const [rel, fn, done] of edits) {
  const file = P(rel);
  if (!fs.existsSync(file)) { console.error(`✖ ${rel}: file not found`); bad++; continue; }
  const raw = fs.readFileSync(file, 'utf8'), crlf = raw.includes('\r\n'), text = raw.replace(/\r\n/g, '\n');
  if (done(text)) { console.log(`= ${rel}: already patched`); continue; }
  try { const out = fn(text); plan.push({ rel, file, raw, out: crlf ? out.replace(/\n/g, '\r\n') : out }); console.log(`✓ ${rel}: will change`); }
  catch (e) { if (!(e instanceof Miss)) throw e; console.error(`✖ ${rel}: ${e.message}`); bad++; }
}
for (const [rel, body] of newFiles) {
  const file = P(rel);
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') === body) console.log(`= ${rel}: already there`);
  else if (fs.existsSync(file)) { plan.push({ rel, file, raw: fs.readFileSync(file, 'utf8'), out: body }); console.log(`✓ ${rel}: exists, will be replaced`); }
  else { plan.push({ rel, file, raw: null, out: body }); console.log(`✓ ${rel}: will be created`); }
}
if (bad) { console.error(`\n✖ ${bad} file(s) do not match what this patch expects. Nothing was written. Send me the file(s) named above.`); process.exit(1); }
if (CHECK) { console.log(`\n--check: ${plan.length} file(s) would change. Nothing was written.`); process.exit(0); }
if (plan.length === 0) { console.log('\nNothing to do: everything is already patched.'); process.exit(0); }

const bakDir = P('.patch-backups', 'perf-3d');
for (const { rel, file, raw, out } of plan) {
  if (raw !== null) { const b = path.join(bakDir, rel); fs.mkdirSync(path.dirname(b), { recursive: true }); if (!fs.existsSync(b)) fs.writeFileSync(b, raw); }
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, out);
}
console.log(`\n✓ ${plan.length} file(s) written. Backups: ${path.relative('.', bakDir) || bakDir}`);
console.log('Next: cd dashboard && npx tsc --noEmit && npx vitest run && npm run build   (the host serves dashboard/dist, so rebuild, then hard-refresh the browser)');
