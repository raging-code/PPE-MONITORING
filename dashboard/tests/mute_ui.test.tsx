// @vitest-environment jsdom
// Requirements: REQ-AUD-001
// S7-10 (ADR 0080): the Mute button is on the sound bar in every state, asks before muting, and the muted state survives Start monitoring.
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

const mkGate = () => {
  const ctx = { state: 'suspended', sampleRate: 8000, destination: 'd', resume: vi.fn(async function (this: { state: string }) { ctx.state = 'running'; }),
    createBuffer: (_c: number, n: number) => { const a = new Float32Array(n); return { getChannelData: () => a }; },
    createBufferSource: () => ({ buffer: null, loop: false, connect: vi.fn(), start: vi.fn(), stop: vi.fn() }) };
  const f = vi.fn(async () => ({ status: 200, json: async () => ({ monitoring_active: true }) }) as unknown as Response);
  return createGate({ api: { fetchFn: f as unknown as typeof fetch, getToken: () => 't' }, makeCtx: () => ctx });
};
const deps = () => ({ controller: { start: vi.fn(), login: vi.fn() }, bridge: { init: vi.fn() } });
beforeEach(() => {
  window.sessionStorage.clear(); wdStore.setState({ noData: false, sirenOn: false }); audioStore.setState({ unlocked: false, ctx: null }); gateStore.setState(gateStore.getInitialState());
  liveStore.setState(apply(initialState('CONNECTING'), snapshot() as unknown as ServerMessage).state);
});
afterEach(cleanup);

describe('Mute siren', () => {
  it('is on the sound bar before Start monitoring, asks first, and Cancel changes nothing', () => {
    render(<Shell {...deps()} gate={mkGate()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Mute siren' }));
    expect(screen.getByRole('group', { name: 'Confirm mute' }).textContent).toContain('Mute the siren?');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(gateStore.getState().muted).toBe(false); expect(screen.getByRole('button', { name: 'Mute siren' })).not.toBeNull();
  });
  it('after Start monitoring: Siren ON with Mute siren; Yes, mute silences it and shows Siren muted with Unmute; Unmute brings it back', async () => {
    const gate = mkGate(); render(<Shell {...deps()} gate={gate} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Test sound' })); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Start monitoring' })); });
    await waitFor(() => expect(screen.queryByText('Siren ON')).not.toBeNull());
    expect(audioStore.getState().unlocked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Mute siren' })); fireEvent.click(screen.getByRole('button', { name: 'Yes, mute' }));
    expect(screen.queryByText('Siren muted')).not.toBeNull(); expect(screen.queryByText('Siren ON')).toBeNull(); expect(audioStore.getState().unlocked).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Unmute' }));
    expect(screen.queryByText('Siren ON')).not.toBeNull(); expect(audioStore.getState().unlocked).toBe(true);
  });
  it('a mute pressed before Start monitoring is kept: the siren starts muted', async () => {
    const gate = mkGate(); render(<Shell {...deps()} gate={gate} />);
    fireEvent.click(screen.getByRole('button', { name: 'Mute siren' })); fireEvent.click(screen.getByRole('button', { name: 'Yes, mute' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Test sound' })); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Start monitoring' })); });
    await waitFor(() => expect(screen.queryByText('Siren muted')).not.toBeNull());
    expect(audioStore.getState().unlocked).toBe(false); expect(screen.queryByText('Siren ON')).toBeNull();
  });
});
