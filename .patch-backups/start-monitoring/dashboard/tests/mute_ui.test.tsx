// @vitest-environment jsdom
// Requirements: REQ-AUD-001
// S7-10 (ADR 0080), S7-12 (ADR 0082): Mute alarms is on the sound bar in every state, asks before muting, mutes the page AND the host, and says plainly when the host did not take it.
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

// A host that answers /api/audio like the real one: host.status is the status of both routes, host.muted the state it holds.
const mkGate = (host = { status: 200, muted: false }) => {
  const ctx = { state: 'suspended', sampleRate: 8000, destination: 'd', resume: vi.fn(async function (this: { state: string }) { ctx.state = 'running'; }),
    createBuffer: (_c: number, n: number) => { const a = new Float32Array(n); return { getChannelData: () => a }; },
    createBufferSource: () => ({ buffer: null, loop: false, connect: vi.fn(), start: vi.fn(), stop: vi.fn() }) };
  const f = vi.fn(async (url: string, init?: { method?: string; body?: string }) => {
    if (url === '/api/audio/mute' && init?.method === 'POST' && host.status === 200) host.muted = JSON.parse(String(init.body)).muted;
    const body = url.startsWith('/api/audio') ? (host.status === 200 ? { muted: host.muted, seconds_left: host.muted ? 900 : 0 } : { error_code: 'NOT_FOUND', detail: 'x', retry_after_s: null }) : { monitoring_active: true };
    return { status: url.startsWith('/api/audio') ? host.status : 200, json: async () => body } as unknown as Response;
  });
  const posts = () => f.mock.calls.filter((c) => c[0] === '/api/audio/mute').map((c) => JSON.parse(String((c[1] as { body: string }).body)).muted);
  return { gate: createGate({ api: { fetchFn: f as unknown as typeof fetch, getToken: () => 't' }, makeCtx: () => ctx }), f, host, posts };
};
const pressMute = async () => { fireEvent.click(screen.getByRole('button', { name: 'Mute alarms' })); await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Yes, mute' })); }); };
const deps = () => ({ controller: { start: vi.fn(), login: vi.fn() }, bridge: { init: vi.fn() } });
beforeEach(() => {
  window.sessionStorage.clear(); wdStore.setState({ noData: false, sirenOn: false }); audioStore.setState({ unlocked: false, ctx: null }); gateStore.setState(gateStore.getInitialState());
  liveStore.setState(apply(initialState('CONNECTING'), snapshot() as unknown as ServerMessage).state);
});
afterEach(cleanup);

describe('Mute alarms', () => {
  it('is on the sound bar before Start monitoring, asks first, and Cancel changes nothing', () => {
    const { gate, posts } = mkGate(); render(<Shell {...deps()} gate={gate} />);
    fireEvent.click(screen.getByRole('button', { name: 'Mute alarms' }));
    expect(screen.getByRole('group', { name: 'Confirm mute' }).textContent).toContain('Mute all alarms?');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(gateStore.getState().muted).toBe(false); expect(screen.getByRole('button', { name: 'Mute alarms' })).not.toBeNull(); expect(posts()).toEqual([]);
  });
  it('after Start monitoring: Yes, mute silences the page and the host, shows the time left and Unmute; Unmute brings both back', async () => {
    const { gate, host, posts } = mkGate(); render(<Shell {...deps()} gate={gate} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Test sound' })); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Start monitoring' })); });
    await waitFor(() => expect(screen.queryByText('Siren ON')).not.toBeNull());
    expect(audioStore.getState().unlocked).toBe(true);
    await pressMute();
    expect(screen.queryByText(/Alarms muted/)).not.toBeNull(); expect(screen.queryByText('Siren ON')).toBeNull(); expect(audioStore.getState().unlocked).toBe(false);
    expect(posts()).toEqual([true]); expect(host.muted).toBe(true);
    await waitFor(() => expect(screen.queryByText(/(15:00|14:59) left/)).not.toBeNull());
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Unmute' })); });
    expect(screen.queryByText('Siren ON')).not.toBeNull(); expect(audioStore.getState().unlocked).toBe(true); expect(posts()).toEqual([true, false]); expect(host.muted).toBe(false);
  });
  it('a mute pressed before Start monitoring is kept: the siren starts muted', async () => {
    const { gate } = mkGate(); render(<Shell {...deps()} gate={gate} />);
    await pressMute();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Test sound' })); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Start monitoring' })); });
    await waitFor(() => expect(screen.queryByText(/Alarms muted/)).not.toBeNull());
    expect(audioStore.getState().unlocked).toBe(false); expect(screen.queryByText('Siren ON')).toBeNull();
  });
  it('a host that cannot mute (an older host, 404) is said plainly: the host alarm still sounds, and the page stays muted', async () => {
    const { gate } = mkGate({ status: 404, muted: false }); render(<Shell {...deps()} gate={gate} />);
    await pressMute();
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('The host alarm still sounds'));
    expect(gateStore.getState().muted).toBe(true); expect(gateStore.getState().hostMuted).toBe(false);
  });
  it('follows the host: a mute that ran out is lifted here, and a mute pressed on another screen is shown here', async () => {
    const { gate, host } = mkGate(); render(<Shell {...deps()} gate={gate} />);
    await pressMute();
    expect(gateStore.getState().hostMuted).toBe(true);
    host.muted = false; await act(async () => { await gate.syncMute(); });          // the 15 minutes ran out on the host
    expect(gateStore.getState().muted).toBe(false); expect(screen.getByRole('button', { name: 'Mute alarms' })).not.toBeNull();
    host.muted = true; await act(async () => { await gate.syncMute(); });           // another screen pressed Mute
    expect(gateStore.getState().muted).toBe(true); expect(screen.queryByText(/Alarms muted/)).not.toBeNull();
  });
});
