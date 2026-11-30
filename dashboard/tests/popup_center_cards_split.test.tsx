// @vitest-environment jsdom
// The alert pop-up opens in the middle of the screen over a blurred page (every mode), and every alert has a card of its own.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';
import AlertPopup from '../src/components/AlertPopup.tsx';
import LiveScreen from '../src/components/LiveScreen.tsx';
import { liveStore } from '../src/store/live.ts';
import { uiStore } from '../src/store/ui.ts';
import { apply, initialState } from '../src/store/reducer.ts';
import type { ServerMessage } from '../src/gen/ws.ts';
import { snapshot } from './helpers.ts';

const row = (id: number, type: string, level: string, nodeId = 1) => ({
  alert_id: id, node_id: nodeId, alert_type: type, level, reasons: null, authenticated: 1, episode_id: null, raised_ts: 1000 + id,
  cleared_ts: null, acknowledged_ts: null, acknowledged_by: null, unauth_count: null, last_seen_ts: null,
});
const load = (alerts: unknown[], mode = 'LIVE') => act(() => {
  liveStore.setState(apply(initialState('CONNECTING'), snapshot({ session: { session_id: 4, started_ts: 1, mode, session_label: null }, srv_ts: 2000, open_alerts: alerts }) as unknown as ServerMessage).state);
});
const THREE = [row(1, 'man_down', 'DANGER'), row(2, 'scba_expired', 'DANGER'), row(3, 'signal_lost', 'WARNING')];

beforeEach(() => uiStore.setState({ selected: null, minimized: {}, dismissed: {}, bannerSeen: {}, popupClosed: {} }));
afterEach(cleanup);

describe('pop-up in the middle, page blurred', () => {
  for (const mode of ['LIVE', 'SIMULATOR', 'REPLAY']) {
    it('is centred over a blurred, dimmed backdrop in ' + mode + ' mode, with one row per alert', () => {
      load(THREE, mode); render(<AlertPopup />);
      const back = screen.getByTestId('alert-popup-backdrop'), pop = screen.getByTestId('alert-popup');
      for (const c of ['fixed', 'inset-0', 'place-items-center', 'backdrop-blur-md', 'bg-black/50']) expect(back.className).toContain(c);
      expect(back.contains(pop)).toBe(true);
      expect(pop.className).not.toContain('bottom-4');
      expect(pop.className).not.toContain('right-4');
      expect(within(pop).getAllByRole('listitem')).toHaveLength(3);
    });
  }
  it('Close removes the pop-up together with the blur', () => {
    load([row(1, 'man_down', 'DANGER')]); render(<AlertPopup />);
    fireEvent.click(screen.getByRole('button', { name: /Close alert/ }));
    expect(screen.queryByTestId('alert-popup')).toBeNull();
    expect(screen.queryByTestId('alert-popup-backdrop')).toBeNull();
  });
  it('Close on one row closes only that row: the card stays in the Alerts tab and no chip appears', () => {
    load(THREE); render(<><LiveScreen /><AlertPopup /></>);
    fireEvent.click(screen.getAllByRole('button', { name: /Close alert/ })[0]);
    expect(within(screen.getByTestId('alert-popup')).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByTestId('card-l1-man_down')).toBeTruthy();
    expect(screen.getByTestId('card-l1-scba_expired')).toBeTruthy();
    expect(screen.queryByTestId('chip-l1-man_down')).toBeNull();
    expect(screen.queryByTestId('chip-l1-scba_expired')).toBeNull();
    expect(uiStore.getState().minimized).toEqual({});
  });
  it('Close all closes every row and still leaves every card where it is', () => {
    load(THREE); render(<><LiveScreen /><AlertPopup /></>);
    fireEvent.click(screen.getByTestId('popup-close-all'));
    expect(screen.queryByTestId('alert-popup-backdrop')).toBeNull();
    expect(screen.getByTestId('tray').querySelectorAll('[data-kind="responder"]')).toHaveLength(3);
    expect(uiStore.getState().minimized).toEqual({});
  });
  it('a closed row opens again on a new raise of the same alert', () => {
    load([row(1, 'man_down', 'DANGER')]); render(<AlertPopup />);
    fireEvent.click(screen.getByRole('button', { name: /Close alert/ })); expect(screen.queryByTestId('alert-popup')).toBeNull();
    load([row(1, 'man_down', 'DANGER'), row(9, 'man_down', 'DANGER')]);
    expect(screen.getByTestId('alert-popup')).toBeTruthy();
  });
  it('nothing is drawn, no blur either, when there is no alert', () => {
    load([]); render(<AlertPopup />);
    expect(screen.queryByTestId('alert-popup-backdrop')).toBeNull();
  });
});

describe('one card per alert', () => {
  it('three alerts of one jacket are three cards in the Alerts tab, each with one line', () => {
    load(THREE); render(<LiveScreen />);
    const tray = screen.getByTestId('tray');
    expect(tray.querySelectorAll('[data-kind="responder"]')).toHaveLength(3);
    for (const k of ['l1-man_down', 'l1-scba_expired', 'l1-signal_lost']) expect(within(screen.getByTestId('card-' + k)).getAllByRole('listitem')).toHaveLength(1);
  });
  it('a danger card and a warning card of the same jacket are separate widgets', () => {
    load([row(1, 'man_down', 'DANGER'), row(2, 'heat', 'WARNING'), row(3, 'battery_low', 'WARNING')]); render(<LiveScreen />);
    expect(screen.getByTestId('card-l1-man_down').textContent).not.toContain('HEAT');
    expect(screen.getByTestId('card-l1-heat').textContent).not.toContain('BATTERY');
  });
});
