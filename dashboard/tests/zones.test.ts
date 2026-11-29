// Requirements: REQ-UI-005
import { describe, it, expect } from 'vitest';
import { HOTSPOTS, type HotspotState, type Tone } from '../src/jacket/hotspots.ts';
import { BOX } from '../src/jacket/placement.ts';
import { ZONES, zoneStates } from '../src/jacket/zones.ts';

const all = (over: Partial<Record<string, Tone>> = {}): HotspotState[] => HOTSPOTS.map((h) => ({ id: h.id, label: h.label, tone: over[h.id] ?? 'neutral', word: over[h.id] ? 'faulty' : 'fine' }));

describe('jacket places (part 29.4)', () => {
  it('puts each of the nine components in exactly one place, and every marker lies inside the model', () => {
    const ids = ZONES.flatMap((z) => z.parts).sort();
    expect(ids).toEqual(HOTSPOTS.map((h) => h.id).sort());
    for (const z of ZONES) z.pos.forEach((v, i) => { expect(v).toBeGreaterThanOrEqual(BOX.min[i] - 0.1); expect(v).toBeLessThanOrEqual(BOX.max[i] + 0.1); });
  });
  it('is OK with a tick when every part is fine', () => {
    for (const z of zoneStates(all())) { expect(z.tone).toBe('neutral'); expect(z.word).toBe('OK'); expect(z.icon).toBe('✓'); }
  });
  it('takes the worst part of a place and names the part that is not fine', () => {
    const z = zoneStates(all({ wrist_module: 'warning', cancel_button: 'grey' }));
    const wrist = z.find((x) => x.id === 'wrist')!, others = z.filter((x) => x.id !== 'wrist');
    expect(wrist.tone).toBe('warning'); expect(wrist.word).toBe('Check'); expect(wrist.detail).toContain('Wrist Module & Connector: faulty'); expect(wrist.detail).toContain('CANCEL Button: faulty');
    expect(others.every((x) => x.tone === 'neutral')).toBe(true);
  });
  it('ranks danger over warning over unknown, and says unknown in words', () => {
    expect(zoneStates(all({ co_sensor: 'danger', sht40: 'warning', chest_imu: 'grey' }))[0]).toMatchObject({ tone: 'danger', word: 'ALERT', icon: '✖' });
    expect(zoneStates(all({ battery: 'grey' })).find((x) => x.id === 'controller')).toMatchObject({ tone: 'grey', word: 'No data', icon: '?' });
  });
});
