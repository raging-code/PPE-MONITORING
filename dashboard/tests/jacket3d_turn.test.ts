// Requirements: REQ-UI-005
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
