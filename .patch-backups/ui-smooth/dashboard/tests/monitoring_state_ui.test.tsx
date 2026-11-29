// @vitest-environment jsdom
// Requirements: REQ-AUD-001, REQ-SES-001
// ADR 0084: the sound bar and End shift follow the host's monitoring_active, not only this tab's memory.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/react';
import Shell from '../src/components/Shell.tsx';
import { liveStore } from '../src/store/live.ts';
import { apply, initialState } from '../src/store/reducer.ts';
import { wdStore } from '../src/store/watchdog.ts';
import { audioStore } from '../src/audio/siren.ts';
import { createGate, gateStore } from '../src/audio/gate.ts';
import type { ServerMessage } from '../src/gen/ws.ts';
import { snapshot } from './helpers.ts';

const mkGate = (status = 200) => {
  const ctx = { state: 'suspended', sampleRate: 8000, destination: 'd', resume: vi.fn(async function (this: { state: string }) { ctx.state = 'running'; }),
    createBuffer: (_c: number, n: number) => { const a = new Float32Array(n); return { getChannelData: () => a }; },
    createBufferSource: () => ({ buffer: null, loop: false, connect: vi.fn(), start: vi.fn(), stop: vi.fn() }) };
  const f = vi.fn(async () => ({ status, json: async () => ({ monitoring_active: true }) }) as unknown as Response);
  return { gate: createGate({ api: { fetchFn: f as unknown as typeof fetch, getToken: () => 't' }, makeCtx: () => ctx }), f };
};
const deps = () => ({ controller: { start: vi.fn(), login: vi.fn() }, bridge: { init: vi.fn() } });
const live = (monitoring: boolean) => liveStore.setState(apply(initialState('CONNECTING'), snapshot({ monitoring_active: monitoring }) as unknown as ServerMessage).state);
const endShift = () => screen.getByRole('button', { name: 'End shift' }) as HTMLButtonElement;
beforeEach(() => { window.sessionStorage.clear(); wdStore.setState({ noData: false, sirenOn: false }); audioStore.setState({ unlocked: false, ctx: null }); gateStore.setState(gateStore.getInitialState()); });
afterEach(cleanup);

describe('the sound bar when the host is already monitoring (page reloaded or a second screen)', () => {
  it('does not say "click Start monitoring" and does not ask for the jackets again: one SIREN OFF button turns the sound on', async () => {
    live(true); const { gate, f } = mkGate(); render(<Shell {...deps()} gate={gate} />);
    expect(screen.queryByText('Browser siren off: click Start monitoring')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Start monitoring' })).toBeNull();
    expect(screen.queryByText('Confirm who wears the jackets first.')).toBeNull(); expect(screen.queryByText(/Jackets confirmed/)).toBeNull();
    const on = screen.getByRole('button', { name: 'SIREN OFF: click to enable' }) as HTMLButtonElement; expect(on.disabled).toBe(false);
    await act(async () => { fireEvent.click(on); });
    await waitFor(() => expect(screen.queryByText('Siren ON')).not.toBeNull());
    expect(f.mock.calls.filter((c) => (c as unknown[])[0] === '/api/session/start')).toHaveLength(1); // repeating it is safe on the host
    expect(screen.queryByRole('button', { name: 'SIREN OFF: click to enable' })).toBeNull();
  });
  it('a host that is not monitoring yet still shows the Start monitoring step', () => {
    live(false); const { gate } = mkGate(); render(<Shell {...deps()} gate={gate} />);
    expect(screen.queryByText('Browser siren off: click Start monitoring')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Start monitoring' })).not.toBeNull();
  });
});

describe('End shift follows the host', () => {
  it('is disabled before monitoring and enabled once Start monitoring is accepted, with no reload', async () => {
    live(false); const { gate } = mkGate(); render(<Shell {...deps()} gate={gate} />);
    expect(endShift().disabled).toBe(true); expect(endShift().title).toBe('Start monitoring first');
    fireEvent.click(endShift()); expect(screen.queryByRole('dialog')).toBeNull();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Start monitoring' })); });
    await waitFor(() => expect(endShift().disabled).toBe(false));
    expect(liveStore.getState().monitoringActive).toBe(true);
  });
  it('stays disabled when the host refuses Start monitoring', async () => {
    live(false); const { gate } = mkGate(503); render(<Shell {...deps()} gate={gate} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Start monitoring' })); });
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeNull());
    expect(endShift().disabled).toBe(true); expect(liveStore.getState().monitoringActive).toBe(false);
  });
  it('is enabled at once when the host was already monitoring', () => {
    live(true); const { gate } = mkGate(); render(<Shell {...deps()} gate={gate} />);
    expect(endShift().disabled).toBe(false);
  });
});
