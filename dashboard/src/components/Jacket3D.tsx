import { useEffect, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import type { Group } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { ThreeEvent } from '@react-three/fiber';
import type { HotspotState } from '../jacket/hotspots.ts';
import { ZONE_LOOK, zoneStates, type ZoneId, type ZoneState } from '../jacket/zones.ts';
import { loadJacket } from '../jacket/model.ts';
import { FOV, TARGET, cameraAt, fitDistance, lifted, type ViewName } from '../jacket/placement.ts';

// The 3D jacket (design 3.1, ADR 0078; the dots removed by S7-9, ADR 0079): Three.js through React Three Fiber. It draws only when something changes
// (a turn of the jacket, a resize), so a screen left open for a whole shift does not keep the graphics card busy. The coat itself carries no state yet;
// states, focus and onFocus stay in the props so the rows above (hover rings a row) and a future use of the coat do not need a second change here.
export interface SceneProps {
  states: HotspotState[]; focus: ZoneId | null; onFocus: (id: ZoneId | null) => void;
  view: { name: ViewName; n: number }; onReady: () => void; onFail: (why: string) => void;
}

// One glowing marker on the coat per hardware place (part 29.4): green when fine, yellow to check, red for an alert, grey when unknown.
// The coat hides a marker on its far side. The words and icons are in ZoneLegend, so colour is never the only sign.
function Marker({ z, focused, onFocus }: { z: ZoneState; focused: boolean; onFocus: (id: ZoneId | null) => void }) {
  const { gl } = useThree(), [hot, setHot] = useState(false), c = ZONE_LOOK[z.tone].color;
  const fine = z.tone === 'neutral', lit = !fine || focused || hot; // a box that is fine stays invisible until pointed at or pressed; a problem is never hidden
  const click = (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (e.delta > 4) return; onFocus(focused ? null : z.id); };
  const over = (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); setHot(true); gl.domElement.style.cursor = 'pointer'; };
  const out = () => { setHot(false); gl.domElement.style.cursor = ''; };
  return (
    <group position={lifted(z.spot)} scale={focused ? 1.4 : 1} onClick={click} onPointerOver={over} onPointerOut={out}>
      <mesh><sphereGeometry args={[3.2, 24, 16]} /><meshBasicMaterial color={c} transparent opacity={lit ? (fine ? 0.3 : 0.4) : 0} depthWrite={false} toneMapped={false} /></mesh>
      <mesh><sphereGeometry args={[1.4, 24, 16]} /><meshBasicMaterial color={c} transparent opacity={lit ? 1 : 0} depthWrite={false} toneMapped={false} /></mesh>
    </group>
  );
}

function Scene({ states, focus, onFocus, view, onReady, onFail }: SceneProps) {
  const { camera, gl, invalidate, size } = useThree();
  const [model, setModel] = useState<Group | null>(null);
  const controls = useRef<OrbitControls | null>(null), last = useRef(-1);

  useEffect(() => {
    let live = true;
    loadJacket().then((g) => { if (live) { setModel(g); onReady(); } }, (e: unknown) => { if (live) onFail(e instanceof Error ? e.message : 'unknown error'); });
    return () => { live = false; };
  }, [onReady, onFail]);
  useEffect(() => {
    const c = new OrbitControls(camera, gl.domElement);
    c.target.set(TARGET[0], TARGET[1], TARGET[2]); c.enablePan = false; c.enableDamping = false; c.minPolarAngle = Math.PI * 0.2; c.maxPolarAngle = Math.PI * 0.8;
    const changed = () => invalidate();
    c.addEventListener('change', changed); controls.current = c;
    const lost = (e: Event) => { e.preventDefault(); onFail('the graphics context was lost'); };
    gl.domElement.addEventListener('webglcontextlost', lost);
    return () => { c.removeEventListener('change', changed); c.dispose(); controls.current = null; gl.domElement.removeEventListener('webglcontextlost', lost); };
  }, [camera, gl, invalidate, onFail]);
  // Frame the whole jacket for the shape of the canvas; on the first draw and whenever another side is asked for, the camera goes in front of or behind it.
  useEffect(() => {
    const c = controls.current; if (!c) return;
    const d = fitDistance(size.width, size.height), p = cameraAt(view.name, d);
    if (last.current !== view.n) { camera.position.set(p[0], p[1], p[2]); last.current = view.n; }
    camera.near = Math.max(1, d / 20); camera.far = d * 6; camera.updateProjectionMatrix(); c.minDistance = d * 0.5; c.maxDistance = d * 1.6; c.update();
    invalidate();
  }, [camera, invalidate, size.width, size.height, view.n, view.name]);
  useEffect(() => { invalidate(); }, [model, invalidate]);

  return (
    <>
      <hemisphereLight args={['#ffffff', '#8a8a8a', 2.2]} />
      <directionalLight position={[30, 60, 90]} intensity={1.4} />
      <directionalLight position={[-30, 40, -90]} intensity={0.8} />
      {model && <primitive object={model} onClick={(e: ThreeEvent<MouseEvent>) => e.stopPropagation()} onPointerOver={(e: ThreeEvent<PointerEvent>) => e.stopPropagation()} />}
      {model && zoneStates(states).map((z) => <Marker key={z.id} z={z} focused={focus === z.id} onFocus={onFocus} />)}
    </>
  );
}

export default function Jacket3D(props: SceneProps) {
  return (
    <Canvas frameloop="demand" dpr={[1, 2]} camera={{ fov: FOV, position: [0, 25, 100] }} gl={{ antialias: true }} style={{ touchAction: 'none' }}>
      <Scene {...props} />
    </Canvas>
  );
}
