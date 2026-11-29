// The four places on the jacket that carry hardware, as the 3D view shows them (part 29.4). Each place gathers the component states of
// jacket/hotspots.ts, which stay the single source of truth: this file only groups them and picks the worst one. Pure: no DOM, no Three.js.
// Where the parts sit follows the hardware drawing: sensors box (CO, SHT40, IMU) on the chest, wrist strap (wrist module, CANCEL button),
// microcontroller box (ESP32, battery, LoRa, buzzer and LED) low on the front. The SCBA coupling has no box in the drawing, so it is marked on the back.
import type { HotspotId, HotspotState, Tone } from './hotspots.ts';
import type { V3 } from './placement.ts';

export type ZoneId = 'sensors' | 'wrist' | 'controller' | 'scba';
export interface Zone { id: ZoneId; label: string; parts: HotspotId[]; pos: V3; normal: V3 }
export interface ZoneState { id: ZoneId; label: string; tone: Tone; word: string; icon: string; detail: string; spot: { pos: V3; normal: V3 }; parts: HotspotState[] }

// Positions are on the surface of dashboard/public/jacket_model.glb (same axes and units as placement.ts). Move a marker by changing its pos only.
export const ZONES: Zone[] = [
  { id: 'sensors', label: 'Sensors box', parts: ['co_sensor', 'sht40', 'chest_imu'], pos: [-8.1, 29.8, 6.6], normal: [0.09, 0.22, 0.97] },
  { id: 'wrist', label: 'Wrist strap', parts: ['wrist_module', 'cancel_button'], pos: [-24.6, 15.2, 4.0], normal: [0.12, 0.0, 0.99] },
  { id: 'controller', label: 'Controller box', parts: ['battery', 'radio_node', 'buzzer_led'], pos: [-14.0, 10.0, 7.0], normal: [0.0, 0.1, 0.99] },
  { id: 'scba', label: 'SCBA coupling', parts: ['scba_coupling'], pos: [0.0, 34.8, -6.3], normal: [0.02, 0.2, -0.98] },
];

const RANK: Record<Tone, number> = { neutral: 0, grey: 1, warning: 2, danger: 3 };
// Colour is never alone: every tone also has an icon and a word (design 3.6, 3.13).
export const ZONE_LOOK: Record<Tone, { icon: string; word: string; color: string }> = {
  neutral: { icon: '✓', word: 'OK', color: '#22c55e' },
  grey: { icon: '?', word: 'No data', color: '#9aa6ba' },
  warning: { icon: '▲', word: 'Check', color: '#facc15' },
  danger: { icon: '✖', word: 'ALERT', color: '#ef4444' },
};

/** One state per place: the worst tone of its parts; the detail names the parts that are not fine, or lists the parts when all is fine. */
export function zoneStates(states: HotspotState[]): ZoneState[] {
  const by = new Map(states.map((s) => [s.id, s]));
  return ZONES.map((z) => {
    const parts = z.parts.map((id) => by.get(id)).filter((p): p is HotspotState => p !== undefined);
    const tone = parts.reduce<Tone>((w, p) => (RANK[p.tone] > RANK[w] ? p.tone : w), 'neutral');
    const bad = parts.filter((p) => p.tone !== 'neutral');
    const detail = bad.length > 0 ? bad.map((p) => `${p.label}: ${p.word}`).join(' · ') : parts.map((p) => p.label).join(' · ');
    const look = ZONE_LOOK[tone];
    return { id: z.id, label: z.label, tone, word: look.word, icon: look.icon, detail, spot: { pos: z.pos, normal: z.normal }, parts };
  });
}
