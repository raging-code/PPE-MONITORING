// Where the nine hotspots sit on dashboard/public/jacket_model.glb (ADR 0078). Pure: no DOM, no Three.js, so it is tested without a graphics card.
// The model's axes: +Y up, +Z front (the wearer's chest), +X the wearer's left; 56.7 wide, 50 high, 18.9 deep in the units of the file.
// Each point was found by casting a ray onto the mesh from the front or the back at a chosen spot, so it lies on the surface; 'normal' points out of the jacket.
// shared/hotspots.json (frozen, written for an STL) is not changed: its ids and order still drive the rows; only the position comes from here.
import type { HotspotId, Tone } from './hotspots.ts';

export type V3 = [number, number, number];
export type ViewName = 'front' | 'back';
export const MODEL_SHA256 = '2bf0d057ee95c3a30016ba65b0877e52e2129f369a5e446802f7c077d999f17d';
export const BOX = { min: [-28.41, 0, -9.5] as V3, max: [28.34, 50, 9.43] as V3 };
export const TARGET: V3 = [0, 25, 0];
export const SPOTS: Record<HotspotId, { pos: V3; normal: V3 }> = {
  co_sensor: { pos: [-8.7, 30.6, 4.7], normal: [0.09, 0.22, 0.97] },
  sht40: { pos: [8.1, 30.6, 5.7], normal: [0.35, 0.29, 0.89] },
  chest_imu: { pos: [-0.2, 30.1, 6.2], normal: [-0.32, 0.22, 0.92] },
  wrist_module: { pos: [-23.9, 15.4, 4.0], normal: [0.12, 0.0, 0.99] },
  scba_coupling: { pos: [-0.0, 34.8, -6.3], normal: [0.02, 0.2, -0.98] },
  battery: { pos: [-0.0, 17.4, -8.3], normal: [0.01, 0.22, -0.98] },
  radio_node: { pos: [8.5, 34.8, -6.4], normal: [0.22, 0.33, -0.92] },
  buzzer_led: { pos: [-7.9, 38.2, 2.3], normal: [-0.19, 0.51, 0.84] },
  cancel_button: { pos: [7.9, 38.2, 2.3], normal: [0.24, 0.67, 0.7] },
};
export const DOT_RADIUS = 1.1, FOCUS_SCALE = 1.5, LIFT = 0.9, FOV = 30;
export const TONE_COLOR: Record<Tone, string> = { neutral: '#111827', grey: '#6b7280', warning: '#facc15', danger: '#b91c1c' };
export const OUTLINE: Record<Tone, string> = { neutral: '#ffffff', grey: '#ffffff', warning: '#111827', danger: '#ffffff' };

/** The dot sits a little off the surface so the cloth never hides it. */
export const lifted = (s: { pos: V3; normal: V3 }): V3 => [s.pos[0] + s.normal[0] * LIFT, s.pos[1] + s.normal[1] * LIFT, s.pos[2] + s.normal[2] * LIFT];
/** A dot is drawn only while its surface looks towards the camera (the dot on the far side of the coat is hidden, not seen through it). */
export function facing(s: { pos: V3; normal: V3 }, cam: V3): boolean {
  const d: V3 = [cam[0] - s.pos[0], cam[1] - s.pos[1], cam[2] - s.pos[2]];
  const len = Math.hypot(d[0], d[1], d[2]) || 1;
  return (d[0] * s.normal[0] + d[1] * s.normal[1] + d[2] * s.normal[2]) / len > 0.15;
}
/** Camera distance that frames the whole jacket for a canvas of this shape (vertical field of view FOV). */
export function fitDistance(width: number, height: number): number {
  const t = Math.tan((FOV / 2) * Math.PI / 180), aspect = width > 0 && height > 0 ? width / height : 1;
  const h = (BOX.max[1] - BOX.min[1]) / 2 * 1.12, w = (BOX.max[0] - BOX.min[0]) / 2 * 1.12;
  return Math.max(h / t, w / (t * aspect)) + (BOX.max[2] - BOX.min[2]) / 2;
}
/** The camera position for a side of the jacket at a distance, at the height of the target. */
export const cameraAt = (view: ViewName, dist: number): V3 => [TARGET[0], TARGET[1], TARGET[2] + (view === 'front' ? dist : -dist)];
/** True when this browser can draw WebGL at all; jsdom (the tests) and old machines say no, and then only the rows are shown. */
export function canDraw(): boolean {
  try {
    if (typeof WebGL2RenderingContext === 'undefined' && typeof WebGLRenderingContext === 'undefined') return false;
    const c = document.createElement('canvas'); return !!(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch { return false; }
}
