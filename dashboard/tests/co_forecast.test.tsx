// @vitest-environment jsdom
// Part 2: the CO forecast in the CO row. The host sends no ml message yet, so "Untrained (Insufficient data)" is the normal text today.
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import SidePanel from '../src/components/SidePanel.tsx';
import { readingRows, type ReadingLimits } from '../src/alerts/readings.ts';
import { apply, initialState, type MlInfo } from '../src/store/reducer.ts';
import type { NodeSnap, ServerMessage } from '../src/gen/ws.ts';
import { snapshot } from './helpers.ts';

const K: ReadingLimits = { bat_low_pct: 20, bat_warn_pct: 10, co_clamp_max_ppm: 500, mandown_still_s: 30 };
const N = (o: Partial<NodeSnap> = {}): NodeSnap => ({ node_id: 1, alias: 'FF-01', last_rx_ts: 900, co_ppm: 12, temp_c: 31.2, hum_pct: 44, motion_g: 0.08, bat_pct: 86, scba: 1, mandown: 0, level: 'NORMAL',
  link_state: 'ok', status2: 0, flags: 0, id_mode: 73, status3: 0, status4: 0, co_validity: 'VALID', co_reason: null, scba_correction: null, ...o });
const ML = (o: Partial<MlInfo> = {}): MlInfo => ({ forecast_5min_ppm: 42.4, early_warning: false, anomaly_unusual: false, cohb_low: null, cohb_high: null, srv_ts: 2000, ...o });
const co = (n = N(), ml?: MlInfo) => readingRows(n, 1000, undefined, K, ml).find((r) => r.id === 'co')!;
const UNTRAINED = 'CO forecast (5 min): Untrained (Insufficient data)';
afterEach(cleanup);

describe('CO forecast line (Part 2)', () => {
  it('says Untrained (Insufficient data) when the host sent nothing, and keeps the CO text and the 8 rows as they were', () => {
    const rows = readingRows(N(), 1000, undefined, K);
    expect(rows).toHaveLength(8);
    expect(co().text).toBe('12 ppm');
    expect(co().sub).toEqual({ text: UNTRAINED, tone: 'grey' });
  });
  it('says Untrained when the ml message has no number yet', () => {
    expect(co(N(), ML({ forecast_5min_ppm: null })).sub?.text).toBe(UNTRAINED);
  });
  it('shows the forecast in ppm, rounded, once the host sends one', () => {
    expect(co(N(), ML()).sub).toEqual({ text: 'CO forecast (5 min): 42 ppm', tone: 'neutral' });
  });
  it('an early warning is a warning tone with the words, not colour alone', () => {
    expect(co(N(), ML({ early_warning: true })).sub).toEqual({ text: 'CO forecast (5 min): 42 ppm, early warning', tone: 'warning' });
  });
  it('a forecast above the clamp reads 500+', () => {
    expect(co(N(), ML({ forecast_5min_ppm: 730 })).sub?.text).toBe('CO forecast (5 min): 500+ ppm');
  });
  it('an unreliable CO sensor never shows a forecast number', () => {
    const r = co(N({ co_validity: 'UNRELIABLE', co_reason: 'co_range' }), ML());
    expect(r.sub?.text).toBe(UNTRAINED); expect(r.sub?.text).not.toMatch(/ppm|42/); expect(r.text).toBe('low confidence: CO sensor out of range');
  });
});

describe('ml message in the reducer (Part 2)', () => {
  const ml = (o: Record<string, unknown> = {}) => ({ v: 1, type: 'ml', srv_seq: 1, srv_ts: 2000, node_id: 1, forecast_5min_ppm: 42.4, early_warning: true, anomaly_unusual: false, cohb_low: null, cohb_high: null, ...o }) as unknown as ServerMessage;
  const start = () => apply(initialState('CONNECTING'), snapshot() as unknown as ServerMessage).state;
  it('starts empty, stores the message per jacket and moves the sequence on', () => {
    const s0 = start(); expect(s0.ml).toEqual({});
    const r = apply(s0, ml()); expect(r.resync).toBe(false); expect(r.state.lastSeq).toBe(1);
    expect(r.state.ml[1]).toEqual({ forecast_5min_ppm: 42.4, early_warning: true, anomaly_unusual: false, cohb_low: null, cohb_high: null, srv_ts: 2000 });
  });
  it('a newer ml message replaces the older one, and a fresh snapshot clears them', () => {
    const a = apply(start(), ml()).state; const b = apply(a, ml({ srv_seq: 2, forecast_5min_ppm: null, early_warning: false })).state;
    expect(b.ml[1].forecast_5min_ppm).toBeNull();
    expect(apply(b, snapshot() as unknown as ServerMessage).state.ml).toEqual({});
  });
  it('an ml message with a gap in srv_seq still asks for a resync', () => { expect(apply(start(), ml({ srv_seq: 5 })).resync).toBe(true); });
});

describe('side panel shows the forecast under the CO value (Part 2)', () => {
  it('Untrained without ml, the number with ml, and no extra row is added', () => {
    const { rerender } = render(<SidePanel node={N()} now={1000} k={K} />);
    expect(screen.getByTestId('sub-co').textContent).toContain(UNTRAINED);
    expect(screen.getByTestId('row-co').textContent).toContain('12 ppm');
    expect(screen.getByTestId('side').querySelectorAll('[data-testid^="row-"]')).toHaveLength(8);
    rerender(<SidePanel node={N()} now={1000} k={K} ml={ML({ early_warning: true })} />);
    expect(screen.getByTestId('sub-co').textContent).toContain('CO forecast (5 min): 42 ppm, early warning');
    expect(screen.getByTestId('sub-co').getAttribute('data-tone')).toBe('warning');
    expect(screen.getByTestId('side').querySelectorAll('[data-testid^="row-"]')).toHaveLength(8);
  });
});
