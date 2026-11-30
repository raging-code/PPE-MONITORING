// @vitest-environment jsdom
// Requirements: REQ-UI-001, REQ-UI-003, REQ-UI-008
// Alerts column: no Dashboard/Alerts tabs and no red strip at the top. The open alerts and system problems sit in a column beside the jacket card.
// Sessions and Settings are still pop-ups outside the header.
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

describe('the alerts column beside the jacket card', () => {
  it('there are no tabs and no strip at the top', () => {
    load({ open_alerts: [alertBody(2, 'man_down', 'DANGER', 2)] }, [node(1), node(2, 'DANGER')]); render(<LiveScreen />);
    expect(screen.queryByRole('tablist')).toBeNull(); expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.queryByTestId('alert-strip')).toBeNull(); expect(screen.queryByTestId('alerts-count')).toBeNull();
  });
  it('the column sits in the same row as the jacket card, never inside it', () => {
    load(); render(<LiveScreen />);
    const col = screen.getByTestId('panel-alerts'), jacket = screen.getByTestId('panel-jacket');
    expect(col.parentElement).toBe(jacket.parentElement); expect(col.parentElement!.className).toContain('xl:grid-cols-');
    expect(jacket.contains(screen.getByTestId('grid'))).toBe(true); expect(jacket.contains(col)).toBe(false); expect(col.className).not.toMatch(/\bhidden\b/);
  });
  it('with nothing open the column says all is clear', () => {
    load(); render(<LiveScreen />);
    expect(within(screen.getByTestId('panel-alerts')).getByTestId('alerts-clear').textContent).toContain('No open alerts or system problems');
  });
  it('a danger alert puts its card in the column, with its icon and word', () => {
    load({ open_alerts: [alertBody(2, 'man_down', 'DANGER', 2)] }, [node(1), node(2, 'DANGER')]); render(<LiveScreen />);
    const card = screen.getByTestId('card-l2-man_down'); expect(screen.getByTestId('panel-alerts').contains(card)).toBe(true); expect(card.textContent).toContain('DANGER'); expect(card.textContent).toContain('✖');
    expect(screen.queryByTestId('alerts-clear')).toBeNull();
  });
  it('BASE OFFLINE is listed in full in the column, and so is an information notice', () => {
    load({ banners: { ...BAN, base_offline: true } }); const r = render(<LiveScreen />);
    expect(screen.getByTestId('panel-alerts').contains(screen.getByTestId('banner-base_offline'))).toBe(true); expect(screen.getByTestId('banner-base_offline').textContent).toContain('BASE OFFLINE');
    cleanup(); r.unmount(); load({ banners: { ...BAN, host_gap: { gap_s: 2, reason: null } } }); render(<LiveScreen />);
    expect(screen.getByTestId('panel-alerts').contains(screen.getByTestId('banner-host_gap'))).toBe(true); expect(screen.queryByTestId('alerts-clear')).toBeNull();
  });
  it('under the red NO LIVE DATA screen there is no banner', () => {
    load({ banners: { ...BAN, base_offline: true } }); act(() => wdStore.setState({ noData: true, sirenOn: true })); render(<LiveScreen />);
    expect(screen.queryByTestId('banner-base_offline')).toBeNull();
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
