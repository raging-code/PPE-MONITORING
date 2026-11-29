import { memo, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import type { Group, MeshBasicMaterial, Object3D, WebGLRendererParameters } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { ThreeEvent } from '@react-three/fiber';
import type { HotspotState } from '../jacket/hotspots.ts';
import { ZONE_LOOK, zoneStates, type ZoneId, type ZoneState } from '../jacket/zones.ts';
import { loadJacket } from '../jacket/model.ts';
import { FOV, TARGET, cameraAt, facing, fitDistance, lifted, turnAt, turnFrom, type Turn, type ViewName } from '../jacket/placement.ts';

// The 3D jacket (design 3.1, ADR 0078; the dots removed by S7-9, ADR 0079): Three.js through React Three Fiber. It draws only when something changes
// (a turn of the jacket, a resize), so a screen left open for a whole shift does not keep the graphics card busy. The coat itself carries no state yet;
// states, focus and onFocus stay in the props so the rows above (hover rings a row) and a future use of the coat do not need a second change here.
export interface SceneProps {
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
const EASE = 14; // how quickly a marker settles on its new size and glow (per second); 1 / 14 s is about a tenth of a second
const DRAG_SHARP = 0.65; // while turning by hand, draw at this share of the screen's pixel density (never below 1)

// One glowing marker on the coat per hardware place (part 29.4): green when fine, yellow to check, red for an alert, grey when unknown.
// The coat hides a marker on its far side. The words and icons are in ZoneLegend, so colour is never the only sign.
function Marker({ z, focused, onFocus }: { z: ZoneState; focused: boolean; onFocus: (id: ZoneId | null) => void }) {
  const { gl, camera, invalidate } = useThree(), [hot, setHot] = useState(false), c = ZONE_LOOK[z.tone].color;
  // The size and the glow ease to where they should be (ui-smooth) instead of jumping. They are set on the objects, not as props, so React never resets them mid-way.
  const grp = useRef<Group>(null), halo = useRef<MeshBasicMaterial>(null), core = useRef<MeshBasicMaterial>(null), now = useRef({ s: 1, h: 0, c: 0 });
  const calm = useRef(typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const seen = () => facing(z.spot, [camera.position.x, camera.position.y, camera.position.z]); // a marker on the far side of the coat cannot be pointed at
  const fine = z.tone === 'neutral', lit = !fine || focused || hot; // a box that is fine stays invisible until pointed at or pressed; a problem is never hidden
  const click = (e: ThreeEvent<MouseEvent>) => { if (!seen()) return; e.stopPropagation(); if (e.delta > 4) return; onFocus(focused ? null : z.id); };
  const over = (e: ThreeEvent<PointerEvent>) => { if (!seen()) return; e.stopPropagation(); setHot(true); gl.domElement.style.cursor = 'pointer'; };
  const out = () => { setHot(false); gl.domElement.style.cursor = ''; };
  const goal = { s: focused ? 1.4 : 1, h: lit ? (fine ? 0.3 : 0.4) : 0, c: lit ? 1 : 0 };
  useEffect(() => { invalidate(); }, [goal.s, goal.h, goal.c, invalidate]);
  useFrame((_, dt) => {
    const a = now.current, k = calm.current ? 1 : 1 - Math.exp(-EASE * Math.min(dt, 0.1));
    a.s += (goal.s - a.s) * k; a.h += (goal.h - a.h) * k; a.c += (goal.c - a.c) * k;
    const done = Math.abs(goal.s - a.s) < 0.002 && Math.abs(goal.h - a.h) < 0.002 && Math.abs(goal.c - a.c) < 0.002;
    if (done) { a.s = goal.s; a.h = goal.h; a.c = goal.c; }
    grp.current?.scale.setScalar(a.s);
    if (halo.current) halo.current.opacity = a.h;
    if (core.current) core.current.opacity = a.c;
    if (!done) invalidate();
  });
  return (
    <group ref={grp} position={lifted(z.spot)} onClick={click} onPointerOver={over} onPointerOut={out}>
      <mesh><sphereGeometry args={[3.2, 24, 16]} /><meshBasicMaterial ref={halo} color={c} transparent opacity={0} depthWrite={false} toneMapped={false} /></mesh>
      <mesh><sphereGeometry args={[1.4, 24, 16]} /><meshBasicMaterial ref={core} color={c} transparent opacity={0} depthWrite={false} toneMapped={false} /></mesh>
    </group>
  );
}

function Scene({ states, focus, onFocus, view, onReady, onFail }: SceneProps) {
  const { camera, gl, invalidate, size, setDpr } = useThree();
  const [model, setModel] = useState<Group | null>(null);
  const controls = useRef<OrbitControls | null>(null), last = useRef(-1);
  const anim = useRef<{ t0: number; name: ViewName; from: Turn } | null>(null), fit = useRef(100), still = useRef(false);

  useEffect(() => {
    let live = true;
    loadJacket().then((g) => { if (live) { setModel(g); onReady(); } }, (e: unknown) => { if (live) onFail(e instanceof Error ? e.message : 'unknown error'); });
    return () => { live = false; };
  }, [onReady, onFail]);
  useEffect(() => {
    const c = new OrbitControls(camera, gl.domElement);
    const calm = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches; // reduced motion: no coasting, no glide
    still.current = calm;
    c.target.set(TARGET[0], TARGET[1], TARGET[2]); c.enablePan = false; c.enableDamping = !calm; c.dampingFactor = 0.12; c.minPolarAngle = Math.PI * 0.2; c.maxPolarAngle = Math.PI * 0.8;
    // While the jacket is turned by hand the picture is drawn at a lower density (a high-density screen has up to four times the pixels); full sharpness returns on release.
    let down = false, rest = 0;
    const begin = () => { down = true; anim.current = null; };
    const finish = () => { down = false; if (rest > 0) { const d = rest; rest = 0; setDpr(d); invalidate(); } };
    const changed = () => { if (down && rest === 0) { const d = gl.getPixelRatio(); if (d > 1) { rest = d; setDpr(Math.max(1, d * DRAG_SHARP)); } } invalidate(); };
    const el = gl.domElement; // the pointer, not the controls' start/end events: those also fire on every notch of the mouse wheel
    c.addEventListener('change', changed); el.addEventListener('pointerdown', begin); el.addEventListener('pointerup', finish); el.addEventListener('pointercancel', finish); controls.current = c;
    const lost = (e: Event) => { e.preventDefault(); onFail('the graphics context was lost'); };
    gl.domElement.addEventListener('webglcontextlost', lost);
    return () => { c.removeEventListener('change', changed); el.removeEventListener('pointerdown', begin); el.removeEventListener('pointerup', finish); el.removeEventListener('pointercancel', finish); if (rest > 0) setDpr(rest); c.dispose(); controls.current = null; gl.domElement.removeEventListener('webglcontextlost', lost); };
  }, [camera, gl, invalidate, onFail, setDpr]);
  // Frame the whole jacket for the shape of the canvas; on the first draw and whenever another side is asked for, the camera goes in front of or behind it.
  useEffect(() => {
    const c = controls.current; if (!c) return;
    const d = fitDistance(size.width, size.height), p = cameraAt(view.name, d);
    fit.current = d;
    if (last.current !== view.n) {
      // The first time the camera is put in place; later, another side is reached by a short turn (at once when the system asks for reduced motion).
      if (last.current < 0 || still.current) { camera.position.set(p[0], p[1], p[2]); anim.current = null; }
      else anim.current = { t0: performance.now(), name: view.name, from: turnFrom([camera.position.x, camera.position.y, camera.position.z], view.name) };
      last.current = view.n;
    }
    camera.near = Math.max(1, d / 20); camera.far = d * 6; camera.updateProjectionMatrix(); c.minDistance = d * 0.5; c.maxDistance = d * 1.6; c.update();
    invalidate();
  }, [camera, invalidate, size.width, size.height, view.n, view.name]);
  useEffect(() => { model?.traverse((o: Object3D) => { o.raycast = NO_HIT; }); invalidate(); }, [model, invalidate]); // belt and braces: the coat is never ray-tested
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
  });

  return (
    <>
      <hemisphereLight args={['#ffffff', '#8a8a8a', 2.2]} />
      <directionalLight position={[30, 60, 90]} intensity={1.4} />
      <directionalLight position={[-30, 40, -90]} intensity={0.8} />
      {model && <primitive object={model} />}
      {model && zoneStates(states).map((z) => <Marker key={z.id} z={z} focused={focus === z.id} onFocus={onFocus} />)}
    </>
  );
}

// The scene only needs to change when a zone's tone or word changes, the focus or the view; every other new reading leaves it alone.
const sameStates = (a: HotspotState[], b: HotspotState[]) => a.length === b.length && a.every((x, i) => x.id === b[i].id && x.tone === b[i].tone && x.word === b[i].word);
const same = (a: SceneProps, b: SceneProps) => a.focus === b.focus && a.view === b.view && a.onFocus === b.onFocus && a.onReady === b.onReady && a.onFail === b.onFail && sameStates(a.states, b.states);

function Jacket3D(props: SceneProps) {
  return (
    <Canvas frameloop="demand" dpr={DPR} camera={CAMERA} gl={GL} style={STYLE}>
      <Scene {...props} />
    </Canvas>
  );
}

export default memo(Jacket3D, same);
