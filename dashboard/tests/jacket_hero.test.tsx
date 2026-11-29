// @vitest-environment jsdom
// Requirements: REQ-UI-005, REQ-UI-007
// S7-11 (ADR 0081): the jacket hero (components, 3D jacket, CO gauge) and the Control Room colours.
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, within, act } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import JacketView from '../src/components/JacketView.tsx';
import { liveStore } from '../src/store/live.ts';
import { apply, initialState } from '../src/store/reducer.ts';
import type { ServerMessage } from '../src/gen/ws.ts';
import { snapshot } from './helpers.ts';

const node = (over: Record<string, unknown> = {}) => ({ node_id: 1, alias: 'FF-01', last_rx_ts: 900, co_ppm: 12, temp_c: 31.2, hum_pct: 44, motion_g: 0.08, bat_pct: 86, scba: 1, mandown: 0, level: 'NORMAL', link_state: 'ok',
  status2: 2, flags: 0, id_mode: 73, status3: 0, status4: 0, co_validity: 'VALID', co_reason: null, scba_correction: null, ...over }) as never;
const lim = { bat_warn_pct: 10, co_clamp_max_ppm: 500 };
beforeEach(() => { act(() => { liveStore.setState(apply(initialState('CONNECTING'), snapshot({ constants: { co_warn_ppm: 35, co_danger_ppm: 200 } }) as unknown as ServerMessage).state); }); });
afterEach(cleanup);

describe('jacket hero', () => {
  it('shows the CO number, the level icon and word, and both limits next to the nine component rows', () => {
    render(<JacketView node={node()} alerts={[]} limits={lim} />);
    const g = screen.getByTestId('co-gauge');
    expect(g.textContent).toContain('12'); expect(g.textContent).toContain('ppm'); expect(g.textContent).toContain('✓ OK'); expect(g.textContent).toContain('Warning 35'); expect(g.textContent).toContain('Danger 200');
    expect(within(screen.getByTestId('grid')).getAllByRole('listitem')).toHaveLength(9);
  });
  it('a danger level says DANGER in words, not only in colour; unreliable CO shows ? and no number', () => {
    const { rerender } = render(<JacketView node={node({ level: 'DANGER', co_ppm: 250 })} alerts={[]} limits={lim} />);
    expect(screen.getByTestId('co-gauge').textContent).toContain('✖ DANGER');
    rerender(<JacketView node={node({ co_validity: 'UNRELIABLE', co_ppm: 12 })} alerts={[]} limits={lim} />);
    const t = screen.getByTestId('co-gauge'); expect(t.textContent).toContain('?'); expect(t.textContent).not.toContain('12 ppm'); expect(within(t).getByRole('img').getAttribute('aria-label')).toBe('CO unreliable');
  });
});

describe('Control Room colours (3.6)', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.css'), 'utf8');
  const tok = (n: string) => new RegExp(`--color-${n}:\\s*(#[0-9a-fA-F]{6})`).exec(css)![1];
  const lum = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  it('every text pair on the dark screen meets 4.5:1', () => {
    for (const [a, b] of [['fg', 'canvas'], ['fg', 'surface'], ['fg', 'surface-2'], ['dim', 'canvas'], ['dim', 'surface'], ['dim', 'surface-2'], ['canvas', 'accent'], ['accent', 'surface']]) expect(ratio(tok(a), tok(b)), `${a} on ${b}`).toBeGreaterThanOrEqual(4.5);
  });
});
