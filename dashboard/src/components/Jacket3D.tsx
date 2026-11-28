import { useEffect, useRef, useState } from 'react';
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

function Scene({ states, focus, onFocus, view, onReady, onFail }: SceneProps) {
  const { camera, gl, invalidate, size } = useThree();
  const [model, setModel] = useState<Group | null>(null);
  const [cam, setCam] = useState<V3>([0, 25, 100]);
  const controls = useRef<OrbitControls | null>(null), last = useRef(-1);

  useEffect(() => {
    let live = true;
    loadJacket().then((g) => { if (live) { setModel(g); onReady(); } }, (e: unknown) => { if (live) onFail(e instanceof Error ? e.message : 'unknown error'); });
    return () => { live = false; };
  }, [onReady, onFail]);
  useEffect(() => {
    const c = new OrbitControls(camera, gl.domElement);
    c.target.set(TARGET[0], TARGET[1], TARGET[2]); c.enablePan = false; c.enableDamping = false; c.minPolarAngle = Math.PI * 0.2; c.maxPolarAngle = Math.PI * 0.8;
    const changed = () => { setCam([camera.position.x, camera.position.y, camera.position.z]); invalidate(); };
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
}

export default function Jacket3D(props: SceneProps) {
  return (
    <Canvas frameloop="demand" dpr={[1, 2]} camera={{ fov: FOV, position: [0, 25, 100] }} gl={{ antialias: true }} style={{ touchAction: 'none' }}>
      <Scene {...props} />
    </Canvas>
  );
}
