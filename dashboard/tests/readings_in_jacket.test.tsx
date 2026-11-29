// @vitest-environment jsdom
// Requirements: REQ-UI-001, REQ-UI-005
// Part 29.6: the readings panel sits inside the jacket card, under the 3D stage. jsdom cannot draw 3D, so the tiles stand in for the stage here.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, act, within } from '@testing-library/react';
import LiveScreen from '../src/components/LiveScreen.tsx';
import { liveStore } from '../src/store/live.ts';
import { uiStore } from '../src/store/ui.ts';
import { apply, initialState } from '../src/store/reducer.ts';
import { wdStore } from '../src/store/watchdog.ts';
import type { ServerMessage } from '../src/gen/ws.ts';
import { snapshot } from './helpers.ts';

const node = { node_id: 1, alias: 'FF-01', last_rx_ts: 900, co_ppm: 12, temp_c: 31.2, hum_pct: 44, motion_g: 0.08, bat_pct: 86, scba: 1, mandown: 0,
  level: 'NORMAL', link_state: 'ok', status2: 0, flags: 0, id_mode: 73, status3: 0, status4: 0, co_validity: 'VALID', co_reason: null, scba_correction: null };
const load = () => act(() => {
  liveStore.setState(apply(initialState('CONNECTING'), snapshot({ srv_ts: 2000, roster: [{ node_id: 1, alias: 'FF-01', active: 1 }], nodes: [node] }) as unknown as ServerMessage).state);
});
beforeEach(() => { window.sessionStorage.clear(); wdStore.setState({ noData: false, sirenOn: false }); uiStore.setState({ selected: null, minimized: {}, dismissed: {} }); });
afterEach(cleanup);

describe('readings inside the jacket card', () => {
  it('the readings and the one CO chart are inside the jacket overview, after the jacket', () => {
    load(); render(<LiveScreen />);
    const card = screen.getByLabelText('Jacket overview'), side = within(card).getByTestId('side');
    expect(within(side).getByTestId('row-co').textContent).toContain('12 ppm');
    expect(within(side).getByTestId('co-chart')).toBeTruthy(); expect(screen.getAllByTestId('co-chart')).toHaveLength(1);
    expect(card.querySelectorAll('[data-testid="side"]')).toHaveLength(1);
    expect(screen.getByTestId('grid').compareDocumentPosition(side) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it('a custom grid that fails still leaves the readings on screen', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const Broken = () => { throw new Error('webgl lost'); };
    load(); render(<LiveScreen grid={Broken} />);
    expect(screen.getByTestId('jacket-fallback').textContent).toBe('Jacket view unavailable'); expect(screen.getByTestId('side')).toBeTruthy();
    vi.restoreAllMocks();
  });
});
