// @vitest-environment jsdom
// Part 1: the alerts pop-up. A new open alert, estimate or system problem pops up; Close minimizes a card (a chip at the top) or hides the pop-up of a system problem.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';
import LiveScreen from '../src/components/LiveScreen.tsx';
import AlertPopup from '../src/components/AlertPopup.tsx';
import { liveStore } from '../src/store/live.ts';
import { uiStore } from '../src/store/ui.ts';
import { apply, initialState } from '../src/store/reducer.ts';
import { wdStore } from '../src/store/watchdog.ts';
import { buildCards } from '../src/alerts/group.ts';
import { trayOrder } from '../src/alerts/rules.ts';
import { popupItems } from '../src/alerts/popup.ts';
import type { ServerMessage } from '../src/gen/ws.ts';
import { snapshot } from './helpers.ts';

const node = (id: number, level = 'NORMAL') => ({ node_id: id, alias: 'FF-0' + id, last_rx_ts: 900, co_ppm: 12, temp_c: 31.2, hum_pct: 44, motion_g: 0.08, bat_pct: 86, scba: 1, mandown: 0,
  level, link_state: 'ok', status2: 0, flags: 0, id_mode: 73, status3: 0, status4: 0, co_validity: 'VALID', co_reason: null, scba_correction: null });
const alertBody = (id: number, type: string, level: string, nodeId: number, over: Record<string, unknown> = {}) => ({ alert_id: id, node_id: nodeId, alert_type: type, level, reasons: null, authenticated: 1, episode_id: null,
  raised_ts: 1000 + id, cleared_ts: null, acknowledged_ts: null, acknowledged_by: null, unauth_count: null, last_seen_ts: null, ...over });
const BAN = { base_offline: false, logging_fault: false, host_gap: null, host_power: 'ok', audio_fault: false, abi_mismatch: false };
const load = (over: Record<string, unknown> = {}, nodes = [node(1), node(2)]) => act(() => {
  const roster = nodes.map((n) => ({ node_id: n.node_id, alias: n.alias, active: 1 }));
  liveStore.setState(apply(initialState('CONNECTING'), snapshot({ srv_ts: 2000, roster, nodes, ...over }) as unknown as ServerMessage).state);
});
const screenUnderTest = () => render(<><LiveScreen /><AlertPopup /></>); // LiveScreen draws the chips of minimized cards itself
beforeEach(() => { wdStore.setState({ noData: false, sirenOn: false }); uiStore.setState({ selected: null, minimized: {}, dismissed: {}, bannerSeen: {}, popupClosed: {}, tab: 'dashboard' }); });
afterEach(cleanup);

describe('the alerts pop-up', () => {
  it('does not show when nothing is open', () => {
    load(); screenUnderTest();
    expect(screen.queryByTestId('alert-popup')).toBeNull();
  });
  it('a new danger alert pops up with its word and text', () => {
    load({ open_alerts: [alertBody(2, 'man_down', 'DANGER', 2)] }, [node(1), node(2, 'DANGER')]); screenUnderTest();
    const p = screen.getByTestId('alert-popup'); expect(p.textContent).toContain('DANGER'); expect(p.textContent).toContain('FF-02'); expect(p.textContent).toContain('New alerts (1)');
  });
  it('Close only closes the pop-up: no chip appears and the card stays in the Alerts tab', () => {
    load({ open_alerts: [alertBody(2, 'man_down', 'DANGER', 2)] }, [node(1), node(2, 'DANGER')]); screenUnderTest();
    fireEvent.click(within(screen.getByTestId('alert-popup')).getByRole('button', { name: /Close alert/ }));
    expect(screen.queryByTestId('alert-popup')).toBeNull(); expect(screen.queryByTestId('chip-l2-man_down')).toBeNull(); expect(screen.queryByTestId('card-l2-man_down')).not.toBeNull();
  });
  it('a closed card pops up again when it gets a new alert (new signature)', () => {
    load({ open_alerts: [alertBody(2, 'man_down', 'DANGER', 2)] }, [node(1), node(2, 'DANGER')]); screenUnderTest();
    fireEvent.click(within(screen.getByTestId('alert-popup')).getByRole('button', { name: /Close alert/ })); expect(screen.queryByTestId('alert-popup')).toBeNull();
    load({ open_alerts: [alertBody(2, 'man_down', 'DANGER', 2), alertBody(9, 'co_danger', 'DANGER', 2)] }, [node(1), node(2, 'DANGER')]);
    expect(screen.getByTestId('alert-popup')).toBeTruthy();
  });
  it('an alert somebody already acknowledged does not pop up', () => {
    load({ open_alerts: [alertBody(2, 'man_down', 'DANGER', 2, { acknowledged_ts: 1500, acknowledged_by: 'op' })] }, [node(1), node(2, 'DANGER')]); screenUnderTest();
    expect(screen.queryByTestId('alert-popup')).toBeNull();
  });
  it('a system problem pops up; Close hides the pop-up but the problem stays listed', () => {
    load({ banners: { ...BAN, base_offline: true } }); screenUnderTest();
    expect(screen.getByTestId('popup-banner:base_offline').textContent).toContain('BASE OFFLINE');
    fireEvent.click(within(screen.getByTestId('alert-popup')).getByRole('button', { name: /Close alert/ }));
    expect(screen.queryByTestId('alert-popup')).toBeNull(); expect(screen.getByTestId('banner-base_offline')).toBeTruthy();
  });
  it('Close all closes every item at once', () => {
    load({ open_alerts: [alertBody(2, 'man_down', 'DANGER', 2)], banners: { ...BAN, base_offline: true } }, [node(1), node(2, 'DANGER')]); screenUnderTest();
    expect(screen.getByTestId('alert-popup').textContent).toContain('New alerts (2)');
    fireEvent.click(screen.getByTestId('popup-close-all')); expect(screen.queryByTestId('alert-popup')).toBeNull();
  });
  it('under the red NO LIVE DATA screen there is no pop-up', () => {
    load({ banners: { ...BAN, base_offline: true } }); act(() => wdStore.setState({ noData: true, sirenOn: true })); screenUnderTest();
    expect(screen.queryByTestId('alert-popup')).toBeNull();
  });
});

describe('popupItems (pure)', () => {
  const nodes = { 2: node(2, 'DANGER') } as unknown as Record<number, never>;
  const view = () => buildCards(trayOrder([alertBody(2, 'man_down', 'DANGER', 2), alertBody(3, 'co_warning', 'WARNING', 2, { cleared_ts: 1900 })] as never, new Set()));
  it('lists an open card, and nothing once its signature is minimized', () => {
    const v = view(), c = v.cards[0];
    expect(popupItems(v.cards, v.slim, [], {}, {}, nodes)).toHaveLength(1);
    expect(popupItems(v.cards, v.slim, [], { [c.key]: c.sig }, {}, nodes)).toHaveLength(0);
    expect(popupItems(v.cards, v.slim, [], { [c.key]: 'old' }, {}, nodes)).toHaveLength(1);
  });
  it('orders danger before a notice', () => {
    const v = view(), b = { kind: 'host_gap' as const, text: 'gap', level: 'NONE' as const, ackable: true, acked: false };
    const items = popupItems(v.cards, v.slim, [b], {}, {}, nodes);
    expect(items.map((i) => i.level)).toEqual(['DANGER', 'NONE']);
  });
  it('skips an acknowledged banner and one whose text was already closed', () => {
    const v = view(), b = { kind: 'logging_fault' as const, text: 'fault', level: 'WARNING' as const, ackable: true, acked: false };
    expect(popupItems([], [], [{ ...b, acked: true }], {}, {}, nodes)).toHaveLength(0);
    expect(popupItems([], [], [b], {}, { logging_fault: 'fault' }, nodes)).toHaveLength(0);
    expect(popupItems([], [], [b], {}, { logging_fault: 'older text' }, nodes)).toHaveLength(1);
    expect(v.cards.length).toBe(2); // one card per alert
  });
});
