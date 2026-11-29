// @vitest-environment jsdom
// Requirements: REQ-UI-001, REQ-UI-003, REQ-UI-008
// Part 29.7: the Dashboard and Alerts tabs, the strip with the worst open item, and Sessions and Settings as pop-ups outside the header.
// jsdom has no CSS, so "hidden" is checked as the class that hides the inactive tab.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act, within, waitFor } from '@testing-library/react';
import Shell from '../src/components/Shell.tsx';
import LiveScreen from '../src/components/LiveScreen.tsx';
import { liveStore } from '../src/store/live.ts';
import { uiStore } from '../src/store/ui.ts';
import { apply, initialState } from '../src/store/reducer.ts';
import { wdStore } from '../src/store/watchdog.ts';
import type { ServerMessage } from '../src/gen/ws.ts';
import { snapshot } from './helpers.ts';

const node = (id: number, level = 'NORMAL') => ({ node_id: id, alias: `FF-0${id}`, last_rx_ts: 900, co_ppm: 12, temp_c: 31.2, hum_pct: 44, motion_g: 0.08, bat_pct: 86, scba: 1, mandown: 0,
  level, link_state: 'ok', status2: 0, flags: 0, id_mode: 73, status3: 0, status4: 0, co_validity: 'VALID', co_reason: null, scba_correction: null });
const alertBody = (id: number, type: string, level: string, nodeId: number) => ({ alert_id: id, node_id: nodeId, alert_type: type, level, reasons: null, authenticated: 1, episode_id: null,
  raised_ts: 1000 + id, cleared_ts: null, acknowledged_ts: null, acknowledged_by: null, unauth_count: null, last_seen_ts: null });
const BAN = { base_offline: false, logging_fault: false, host_gap: null, host_power: 'ok', audio_fault: false, abi_mismatch: false };
const load = (over: Record<string, unknown> = {}, nodes = [node(1), node(2)]) => act(() => {
  const roster = nodes.map((n) => ({ node_id: n.node_id, alias: n.alias, active: 1 }));
  liveStore.setState(apply(initialState('CONNECTING'), snapshot({ srv_ts: 2000, roster, nodes, ...over }) as unknown as ServerMessage).state);
});
const deps = () => ({ controller: { start: vi.fn(), login: vi.fn() }, bridge: { init: vi.fn() } });
const okHost = (async (url: string) => (/^\/api\/(sessions|firefighters)/.test(String(url)) ? { status: 200, json: async () => [] } : { status: 500, json: async () => ({}) }) as unknown as Response) as unknown as typeof fetch;
beforeEach(() => { window.sessionStorage.clear(); window.sessionStorage.setItem('ppe_token', 't'); wdStore.setState({ noData: false, sirenOn: false }); uiStore.setState({ selected: null, minimized: {}, dismissed: {}, tab: 'dashboard' }); });
afterEach(cleanup);

describe('the Dashboard and Alerts tabs', () => {
  it('open on Dashboard; the Alerts panel is the hidden one, and each tab names its panel', () => {
    load(); render(<LiveScreen />);
    const dash = screen.getByRole('tab', { name: 'Dashboard' }), al = screen.getByRole('tab', { name: 'Alerts' });
    expect(dash.getAttribute('aria-selected')).toBe('true'); expect(al.getAttribute('aria-selected')).toBe('false');
    expect(dash.getAttribute('aria-controls')).toBe('panel-dashboard'); expect(al.getAttribute('aria-controls')).toBe('panel-alerts');
    expect(screen.getByTestId('panel-alerts').className).toMatch(/\bhidden\b/); expect(screen.getByTestId('panel-dashboard').className).not.toMatch(/\bhidden\b/);
    expect(screen.getByTestId('panel-dashboard').contains(screen.getByTestId('grid'))).toBe(true);
  });
  it('pressing Alerts swaps the panels, and the arrow keys move between the tabs', () => {
    load(); render(<LiveScreen />);
    fireEvent.click(screen.getByRole('tab', { name: 'Alerts' }));
    expect(screen.getByTestId('panel-dashboard').className).toMatch(/\bhidden\b/); expect(screen.getByTestId('panel-alerts').className).not.toMatch(/\bhidden\b/); expect(uiStore.getState().tab).toBe('alerts');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Alerts' }), { key: 'ArrowLeft' }); expect(uiStore.getState().tab).toBe('dashboard');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Dashboard' }), { key: 'ArrowRight' }); expect(uiStore.getState().tab).toBe('alerts');
  });
  it('with nothing open there is no strip and no count, and the Alerts tab says all is clear', () => {
    load(); render(<LiveScreen />);
    expect(screen.queryByTestId('alert-strip')).toBeNull(); expect(screen.queryByTestId('alerts-count')).toBeNull();
    expect(within(screen.getByTestId('panel-alerts')).getByTestId('alerts-clear').textContent).toContain('No open alerts or system problems');
  });
  it('a danger alert shows a red strip with icon and word, a count on the tab, and the card in the Alerts tab', () => {
    load({ open_alerts: [alertBody(2, 'man_down', 'DANGER', 2)] }, [node(1), node(2, 'DANGER')]); render(<LiveScreen />);
    const strip = screen.getByTestId('alert-strip');
    expect(strip.getAttribute('data-level')).toBe('DANGER'); expect(strip.className).toContain('bg-level-danger'); expect(strip.textContent).toContain('✖'); expect(strip.textContent).toContain('DANGER:');
    expect(screen.getByTestId('alerts-count').textContent).toContain('1');
    expect(screen.getByTestId('panel-alerts').contains(screen.getByTestId('card-n2'))).toBe(true); expect(screen.queryByTestId('alerts-clear')).toBeNull();
  });
  it('the strip is a button that opens the Alerts tab', () => {
    load({ open_alerts: [alertBody(2, 'man_down', 'DANGER', 2)] }, [node(1), node(2, 'DANGER')]); render(<LiveScreen />);
    fireEvent.click(screen.getByTestId('alert-strip')); expect(uiStore.getState().tab).toBe('alerts'); expect(screen.getByTestId('panel-alerts').className).not.toMatch(/\bhidden\b/);
  });
  it('the worst item is on the strip and the rest are counted; a warning alone is yellow', () => {
    load({ open_alerts: [alertBody(1, 'heat', 'WARNING', 1), alertBody(2, 'man_down', 'DANGER', 2)] }, [node(1, 'WARNING'), node(2, 'DANGER')]); const r = render(<LiveScreen />);
    expect(screen.getByTestId('alert-strip').getAttribute('data-level')).toBe('DANGER'); expect(screen.getByTestId('alert-strip').textContent).toContain('+1 more'); expect(screen.getByTestId('alerts-count').textContent).toContain('2');
    cleanup(); r.unmount(); load({ open_alerts: [alertBody(1, 'heat', 'WARNING', 1)] }, [node(1, 'WARNING'), node(2)]); render(<LiveScreen />);
    const s = screen.getByTestId('alert-strip'); expect(s.className).toContain('bg-level-warning'); expect(s.textContent).toContain('▲'); expect(s.textContent).toContain('WARNING:');
  });
  it('BASE OFFLINE is on the strip and, in full, in the Alerts tab; an information notice is counted but gets no strip', () => {
    load({ banners: { ...BAN, base_offline: true } }); const r = render(<LiveScreen />);
    expect(screen.getByTestId('alert-strip').textContent).toContain('BASE OFFLINE'); expect(screen.getByTestId('panel-alerts').contains(screen.getByTestId('banner-base_offline'))).toBe(true);
    cleanup(); r.unmount(); load({ banners: { ...BAN, host_gap: { gap_s: 2, reason: null } } }); render(<LiveScreen />);
    expect(screen.queryByTestId('alert-strip')).toBeNull(); expect(screen.getByTestId('alerts-count').textContent).toContain('1'); expect(screen.getByTestId('banner-host_gap')).toBeTruthy();
  });
  it('under the red NO LIVE DATA screen there is no strip and no banner', () => {
    load({ banners: { ...BAN, base_offline: true } }); act(() => wdStore.setState({ noData: true, sirenOn: true })); render(<LiveScreen />);
    expect(screen.queryByTestId('alert-strip')).toBeNull(); expect(screen.queryByTestId('banner-base_offline')).toBeNull();
  });
});

describe('Sessions and Settings are pop-ups', () => {
  it('Sessions opens as an overlay in the page body, not inside the header, and Escape closes it', async () => {
    load(); render(<Shell {...deps()} fetchFn={okHost} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sessions' }));
    const region = await screen.findByRole('region', { name: 'Sessions' });
    expect(screen.getByTestId('top').contains(region)).toBe(false); expect(document.body.contains(region)).toBe(true);
    expect(region.parentElement!.className).toContain('fixed'); expect(region.parentElement!.className).toContain('items-center');
    fireEvent.keyDown(screen.getByRole('button', { name: 'Close sessions' }), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Sessions' })).toBeNull());
  });
  it('Settings is drawn outside the header too, so the blurred header cannot clip it', async () => {
    load(); render(<Shell {...deps()} fetchFn={okHost} />);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const region = await screen.findByRole('region', { name: 'Settings' });
    expect(screen.getByTestId('top').contains(region)).toBe(false); expect(region.parentElement!.className).toContain('fixed');
  });
});
