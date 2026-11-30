// @vitest-environment jsdom
// Simulation tester: the floating SIM button (SIMULATOR hosts only) that raises any alert on the screen so the reaction can be watched.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import SimPanel from '../src/components/SimPanel.tsx';
import AlertPopup from '../src/components/AlertPopup.tsx';
import { liveStore } from '../src/store/live.ts';
import { uiStore } from '../src/store/ui.ts';
import { apply, initialState } from '../src/store/reducer.ts';
import { wdStore } from '../src/store/watchdog.ts';
import { simStore } from '../src/sim/overlay.ts';
import { clampPos, panelPlacement } from '../src/sim/position.ts';
import { CATALOG } from '../src/alerts/catalog.ts';
import type { ServerMessage } from '../src/gen/ws.ts';
import { snapshot } from './helpers.ts';

const SIM = { session_id: 4, started_ts: 1, mode: 'SIMULATOR', session_label: null };
const load = (session: Record<string, unknown> = SIM) => act(() => {
  liveStore.setState(apply(initialState('CONNECTING'), snapshot({ session, srv_ts: 2000 }) as unknown as ServerMessage).state);
});
const press = (id: string) => act(() => { fireEvent.click(screen.getByTestId(id)); });
const simAlerts = () => Object.values(liveStore.getState().alerts).filter((a) => a.alert_id < 0);
const openPanel = () => act(() => { fireEvent.click(screen.getByTestId('sim-fab')); });

beforeEach(() => {
  window.localStorage.clear();
  simStore.setState({ open: false, nodeId: null, seq: 0, items: {} });
  wdStore.setState({ noData: false, sirenOn: false });
  uiStore.setState({ selected: null, minimized: {}, dismissed: {}, bannerSeen: {}, popupClosed: {}, tab: 'dashboard' });
});
afterEach(cleanup);

describe('simulation tester: the button', () => {
  it('is not there on a LIVE host', () => {
    load({ ...SIM, mode: 'LIVE' }); render(<SimPanel />);
    expect(screen.queryByTestId('sim-fab')).toBeNull();
  });
  it('is there on a SIMULATOR host, opens the list on a press and closes it on Close', () => {
    load(); render(<SimPanel />);
    expect(screen.queryByTestId('sim-panel')).toBeNull();
    openPanel(); expect(screen.queryByTestId('sim-panel')).not.toBeNull();
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Close' })); });
    expect(screen.queryByTestId('sim-panel')).toBeNull();
  });
  it('lists every alert type of the catalog', () => {
    load(); render(<SimPanel />); openPanel();
    for (const e of CATALOG) expect(screen.queryByTestId('sim-row-' + e.type), e.type).not.toBeNull();
  });
  it('moves with the arrow keys, stays in the window and remembers its place', () => {
    load(); render(<SimPanel />);
    const box = () => screen.getByTestId('sim-widget') as HTMLElement, left = () => parseFloat(box().style.left);
    const x0 = left();
    act(() => { fireEvent.keyDown(screen.getByTestId('sim-fab'), { key: 'ArrowRight' }); });
    expect(left()).toBe(x0 + 16);
    expect(JSON.parse(window.localStorage.getItem('ppe.sim.pos') ?? 'null').x).toBe(x0 + 16);
    for (let i = 0; i < 200; i++) act(() => { fireEvent.keyDown(screen.getByTestId('sim-fab'), { key: 'ArrowLeft', shiftKey: true }); });
    expect(left()).toBe(8);
  });
  it('clamps a position into the window and puts the panel on the roomy side', () => {
    expect(clampPos({ x: -50, y: 9999 }, 1000, 600)).toEqual({ x: 8, y: 600 - 56 - 8 });
    const low = panelPlacement({ x: 900, y: 500 }, 1000, 600), high = panelPlacement({ x: 10, y: 20 }, 1000, 600);
    expect(low.below).toBe(false); expect(high.below).toBe(true);
    expect(900 + low.left + low.width).toBeLessThanOrEqual(1000 - 8); // right edge inside the window
  });
});

describe('simulation tester: pressing an alert', () => {
  it('raises a man-down alert and its episode on the chosen jacket, and a second press clears it', () => {
    load(); render(<SimPanel />); openPanel();
    press('sim-man_down-DANGER');
    const a = simAlerts();
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ alert_type: 'man_down', level: 'DANGER', node_id: 1, acknowledged_ts: null, cleared_ts: null });
    expect(liveStore.getState().episodes[a[0].alert_id]).toMatchObject({ kind: 'MAN_DOWN', state: 'OPEN', node_id: 1 });
    expect(liveStore.getState().nodes[1].mandown).toBe(1);
    expect(screen.getByTestId('sim-count').textContent).toBe('1');
    press('sim-man_down-DANGER');
    expect(simAlerts()).toHaveLength(0);
    expect(Object.keys(liveStore.getState().episodes)).toHaveLength(0);
    expect(screen.queryByTestId('sim-count')).toBeNull();
  });
  it('shows up in the alert pop-up like a host alert', () => {
    load(); render(<><SimPanel /><AlertPopup /></>); openPanel();
    press('sim-man_down-DANGER');
    expect(screen.getByTestId('alert-popup').textContent).toContain('FF-01 MAN-DOWN: no response');
  });
  it('a warning and a danger level of the same alert replace each other', () => {
    load(); render(<SimPanel />); openPanel();
    press('sim-co_threshold-WARNING'); expect(simAlerts().map((a) => a.level)).toEqual(['WARNING']);
    press('sim-co_threshold-DANGER'); expect(simAlerts().map((a) => a.level)).toEqual(['DANGER']);
    expect(liveStore.getState().nodes[1].co_ppm).toBe(180);
  });
  it('the jacket values are pinned against host readings and put back on clear', () => {
    load(); render(<SimPanel />); openPanel();
    press('sim-link_lost-DANGER'); expect(liveStore.getState().nodes[1].link_state).toBe('link_lost');
    act(() => { liveStore.setState({ nodes: { 1: { ...liveStore.getState().nodes[1], link_state: 'ok' } } }); }); // a host message writes over it
    expect(liveStore.getState().nodes[1].link_state).toBe('link_lost');
    press('sim-link_lost-DANGER'); expect(liveStore.getState().nodes[1].link_state).toBe('ok');
  });
  it('a simulated alert survives a new snapshot from the host', () => {
    load(); render(<SimPanel />); openPanel(); press('sim-heat-WARNING');
    load(); // reconnect: the snapshot replaces the alerts
    expect(simAlerts()).toHaveLength(1);
  });
  it('a system banner is laid over the host banners, kept when the host sends its own, and removed on the second press', () => {
    load(); render(<SimPanel />); openPanel();
    press('sim-base_offline-DANGER'); expect(liveStore.getState().banners?.base_offline).toBe(true);
    act(() => { liveStore.setState({ banners: { base_offline: false, logging_fault: true, host_gap: null, host_power: 'ac', audio_fault: false, abi_mismatch: false } }); });
    expect(liveStore.getState().banners).toMatchObject({ base_offline: true, logging_fault: true });
    press('sim-base_offline-DANGER');
    expect(liveStore.getState().banners).toMatchObject({ base_offline: false, logging_fault: true }); // the host's own flag stays
  });
  it('RECOVERING and NO LIVE DATA use their own switches, and go off again', () => {
    load(); render(<SimPanel />); openPanel();
    press('sim-recovering-NONE'); expect(liveStore.getState().recovering).toBe(true);
    press('sim-recovering-NONE'); expect(liveStore.getState().recovering).toBe(false);
    press('sim-no_live_data-DANGER'); expect(wdStore.getState()).toEqual({ noData: true, sirenOn: true });
    press('sim-no_live_data-DANGER'); expect(wdStore.getState()).toEqual({ noData: false, sirenOn: false });
  });
  it('Clear all removes everything, and so does a host that stops being a simulator', () => {
    load(); render(<SimPanel />); openPanel();
    press('sim-man_down-DANGER'); press('sim-audio_fault-NONE');
    expect(screen.getByTestId('sim-count').textContent).toBe('2');
    press('sim-clear-all');
    expect(simAlerts()).toHaveLength(0); expect(liveStore.getState().banners?.audio_fault).toBe(false);
    press('sim-heat-WARNING'); expect(simAlerts()).toHaveLength(1);
    load({ ...SIM, mode: 'LIVE' });
    expect(simAlerts()).toHaveLength(0); expect(Object.keys(simStore.getState().items)).toHaveLength(0);
  });
  it('an alert that belongs to no jacket needs none', () => {
    load(); render(<SimPanel />); openPanel(); press('sim-button_stuck-NONE');
    expect(simAlerts()[0]).toMatchObject({ alert_type: 'button_stuck', node_id: null });
  });
});
