// Requirements: REQ-UI-005
import { describe, it, expect } from 'vitest';
import { HOTSPOTS } from '../src/jacket/hotspots.ts';
import { BOX, SPOTS, cameraAt, facing, fitDistance, lifted } from '../src/jacket/placement.ts';

describe('3D jacket placement (ADR 0078)', () => {
  it('has a point for each of the nine hotspots of shared/hotspots.json, inside the model, with a unit normal', () => {
    expect(Object.keys(SPOTS).sort()).toEqual(HOTSPOTS.map((h) => h.id).sort());
    for (const s of Object.values(SPOTS)) {
      s.pos.forEach((v, i) => { expect(v).toBeGreaterThanOrEqual(BOX.min[i] - 0.1); expect(v).toBeLessThanOrEqual(BOX.max[i] + 0.1); });
      expect(Math.hypot(...s.normal)).toBeGreaterThan(0.95); expect(Math.hypot(...s.normal)).toBeLessThan(1.05);
    }
  });
  it('shows the chest dots from the front and the back dots from behind, never both', () => {
    const front = cameraAt('front', 100), back = cameraAt('back', 100);
    expect(facing(SPOTS.co_sensor, front)).toBe(true); expect(facing(SPOTS.co_sensor, back)).toBe(false);
    expect(facing(SPOTS.battery, back)).toBe(true); expect(facing(SPOTS.battery, front)).toBe(false);
  });
  it('lifts a dot off the surface along its normal and frames a narrow canvas from further away', () => {
    const s = SPOTS.battery, at = lifted(s); expect(at[2]).toBeLessThan(s.pos[2]);
    expect(fitDistance(200, 400)).toBeGreaterThan(fitDistance(800, 400));
  });
});
