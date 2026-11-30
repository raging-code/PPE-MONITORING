// @vitest-environment jsdom
// Requirements: REQ-AUD-001, REQ-SES-001, REQ-SES-002
// ADR 0085: End shift ends monitoring and the jacket confirmation. Every shift starts with Start monitoring and the jacket choices, nothing is confirmed for the operator, a confirmation can be changed,
// and Mute is in the top strip beside Sessions, Settings, End shift and Log out.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act, waitFor, within } from '@testing-library/react';
import Shell from '../src/components/Shell.tsx';
import { liveStore } from '../src/store/live.ts';
import { apply, initialState } from '../src/store/reducer.ts';
import { wdStore } from '../src/store/watchdog.ts';
import { audioStore } from '../src/audio/siren.ts';
import { createGate, gateStore } from '../src/audio/gate.ts';
import { resetWearers, setWearers } from '../src/store/wearers.ts';
import type { ServerMessage } from '../src/gen/ws.ts';
import { snapshot } from './helpers.ts';

const ROW = (id: number, node: number | null) => ({ firefighter_id: id, alias: `FFR-0${id}`, full_name: `Person ${id}`, sex: null, age_years: 30, height_cm: 170, weight_kg: 70, resting_hr: 60, max_hr: null, smoker: false, years_service: null, consent_ts: 1, consent_form_version: 'v1', active: true, node_id: node });
// A host like the real one after ADR 0085: End shift empties every jacket and the new session is not monitoring; /session/start turns monitoring on again.
function host(start: ReturnType<typeof ROW>[]) {
  let list = start; const calls: string[] = [];
  const reply = (status: number, b: unknown) => ({ status, json: async () => b }) as unknown as Response;
  const fetchFn = (async (url: string, init: RequestInit) => {
    const method = String(init.method); calls.push(`${method} ${url}`);
    if (url === '/api/firefighters' && method === 'GET') return reply(200, list);
    if (url === '/api/session/end') { list = list.map((r) => ({ ...r, node_id: null })); return reply(200, { closed_session_id: 1, new_session_id: 2, backup_ok: true }); }
    if (url === '/api/session/start') return reply(200, { monitoring_active: true });
    if (url.startsWith('/api/audio')) return reply(200, { muted: false, seconds_left: 0 });
    if (url.startsWith('/api/sessions')) return reply(200, []);
    return reply(500, {});
  }) as unknown as typeof fetch;
  return { calls, fetchFn };
}
const mkGate = (fetchFn: typeof fetch) => {
  const ctx = { state: 'suspended', sampleRate: 8000, destination: 'd', resume: vi.fn(async function () { ctx.state = 'running'; }),
    createBuffer: (_c: number, n: number) => { const a = new Float32Array(n); return { getChannelData: () => a }; }, createBufferSource: () => ({ buffer: null, loop: false, connect: vi.fn(), start: vi.fn(), stop: vi.fn() }) };
  return createGate({ api: { fetchFn, getToken: () => 't' }, makeCtx: () => ctx });
};
const deps = () => ({ controller: { start: vi.fn(), login: vi.fn() }, bridge: { init: vi.fn() } });
const live = (monitoring: boolean) => liveStore.setState(apply(initialState('CONNECTING'), snapshot({ monitoring_active: monitoring }) as unknown as ServerMessage).state);
const startBtn = () => screen.getByRole('button', { name: 'Start monitoring' }) as HTMLButtonElement;
const endBtn = () => screen.getByRole('button', { name: 'End shift' }) as HTMLButtonElement;
const confirm = async () => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Confirm who wears the jackets' })); }); };
const system = (sessionId: number) => ({ v: 1, type: 'system', srv_seq: 1, srv_ts: 9000, base: 'ok', recovering: false, session_id: sessionId, session_mode: 'LIVE', replay: null, rejected_frames: 0, logging_fault: false, host_gap: null, host_power: 'ok', audio_fault: false, abi_mismatch: false, banner: null, acknowledged_ts: null });
// Start monitoring for shift one: confirm, Start monitoring, wait for the siren.
async function firstShift(h: ReturnType<typeof host>) {
  await confirm(); await waitFor(() => expect(startBtn().disabled).toBe(false));
  await act(async () => { fireEvent.click(startBtn()); }); await waitFor(() => expect(screen.queryByText('Siren ON')).not.toBeNull()); await waitFor(() => expect(endBtn().disabled).toBe(false));
  expect(h.calls).toContain('POST /api/session/start');
}
async function endShift() {
  fireEvent.click(endBtn()); fireEvent.change(screen.getByLabelText('Type END to confirm'), { target: { value: 'END' } });
  await act(async () => { fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'End shift' })); });
  await screen.findByRole('region', { name: 'Shift summary' });
}
beforeEach(() => { window.sessionStorage.clear(); window.sessionStorage.setItem('ppe_token', 't'); wdStore.setState({ noData: false, sirenOn: false }); audioStore.setState({ unlocked: false, ctx: null }); gateStore.setState(gateStore.getInitialState()); resetWearers(); });
afterEach(cleanup);

describe('after End shift the next shift starts from the beginning', () => {
  it('shows Start monitoring and the jacket choices again, with nothing confirmed, even when nobody wore a jacket', async () => {
    const h = host([ROW(1, null)]); live(false); setWearers([ROW(1, null)]); const gate = mkGate(h.fetchFn); render(<Shell {...deps()} gate={gate} fetchFn={h.fetchFn} />);
    await firstShift(h); expect(screen.queryByText(/Jackets confirmed: FF-01 nobody/)).toBeNull(); // confirmation of nobody: the line is gone while monitoring, the check is not shown mid-shift
    await endShift();
    expect(screen.queryByText('Siren ON')).toBeNull(); expect(audioStore.getState().unlocked).toBe(false); expect(gateStore.getState().started).toBe(false);
    expect(screen.queryByText('Browser siren off: click Start monitoring')).toBeNull(); expect(startBtn().disabled).toBe(true);
    expect(screen.getByRole('group', { name: 'Who wears the jackets today' })).toBeTruthy(); expect(screen.queryByText(/Jackets confirmed/)).toBeNull();
    expect(screen.queryByText('Confirm who wears the jackets first.')).toBeNull();
    expect(endBtn().disabled).toBe(true); expect(endBtn().title).toBe('Start monitoring first');
  });
  it('a new confirmation and a new Start monitoring bring the shift back, and End shift works again', async () => {
    const h = host([ROW(1, 1)]); live(false); setWearers([ROW(1, 1)]); render(<Shell {...deps()} gate={mkGate(h.fetchFn)} fetchFn={h.fetchFn} />);
    await firstShift(h); await endShift(); expect(startBtn().disabled).toBe(true);
    await confirm(); await waitFor(() => expect(startBtn().disabled).toBe(false)); expect(screen.queryByText(/Jackets confirmed: FF-01 nobody/)).not.toBeNull(); // the host ended the jacket, nobody is what is confirmed now
    await act(async () => { fireEvent.click(startBtn()); }); await waitFor(() => expect(screen.queryByText('Siren ON')).not.toBeNull()); await waitFor(() => expect(endBtn().disabled).toBe(false));
    expect(h.calls.filter((c) => c === 'POST /api/session/start')).toHaveLength(2);
  });
  it('another screen that ended the shift: the system message with the new session id does the same here, with no reload', async () => {
    const h = host([ROW(1, 1)]); live(false); setWearers([ROW(1, 1)]); render(<Shell {...deps()} gate={mkGate(h.fetchFn)} fetchFn={h.fetchFn} />);
    await firstShift(h);
    act(() => { liveStore.setState(apply(liveStore.getState(), system(liveStore.getState().session!.session_id + 1) as unknown as ServerMessage).state); });
    await waitFor(() => expect(startBtn().disabled).toBe(true));
    expect(screen.queryByText('Siren ON')).toBeNull(); expect(startBtn().disabled).toBe(true); expect(endBtn().disabled).toBe(true); expect(liveStore.getState().monitoringActive).toBe(false);
  });
  it('the same session id again changes nothing', async () => {
    const h = host([ROW(1, 1)]); live(false); setWearers([ROW(1, 1)]); render(<Shell {...deps()} gate={mkGate(h.fetchFn)} fetchFn={h.fetchFn} />);
    await firstShift(h); act(() => { liveStore.setState(apply(liveStore.getState(), system(liveStore.getState().session!.session_id) as unknown as ServerMessage).state); });
    expect(screen.queryByText('Siren ON')).not.toBeNull(); expect(endBtn().disabled).toBe(false);
  });
});

describe('the jacket confirmation is a click, and it can be changed', () => {
  it('is never confirmed before the click, also on a host where nobody wears a jacket', () => {
    const h = host([ROW(1, null)]); live(false); setWearers([ROW(1, null)]); render(<Shell {...deps()} gate={mkGate(h.fetchFn)} fetchFn={h.fetchFn} />);
    expect(screen.queryByText(/Jackets confirmed/)).toBeNull(); expect(startBtn().disabled).toBe(true);
  });
  it('Change opens the choices again and Start monitoring waits for the next confirmation', async () => {
    const h = host([ROW(1, null), ROW(2, null)]); live(false); setWearers([ROW(1, null), ROW(2, null)]); render(<Shell {...deps()} gate={mkGate(h.fetchFn)} fetchFn={h.fetchFn} />);
    await confirm(); await waitFor(() => expect(screen.queryByText(/Jackets confirmed/)).not.toBeNull()); expect(startBtn().disabled).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    // top-controls: the choices open in a floating panel under the chip (the bar does not grow); Escape puts the old confirmation back
    const panel = screen.getByRole('group', { name: 'Who wears the jackets today' }); expect(panel.className).toContain('absolute'); expect(startBtn().disabled).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('group', { name: 'Who wears the jackets today' })).toBeNull(); expect(screen.queryByText(/Jackets confirmed/)).not.toBeNull(); expect(startBtn().disabled).toBe(false);
  });
});

describe('Start monitoring and the jacket check are in the top right', () => {
  it('both sit in the top strip beside Mute alarms, and the first confirmation is inline (not floating)', () => {
    const h = host([ROW(1, null)]); live(false); setWearers([ROW(1, null)]); render(<Shell {...deps()} gate={mkGate(h.fetchFn)} fetchFn={h.fetchFn} />);
    const nav = screen.getByRole('navigation', { name: 'Session' }), group = screen.getByRole('group', { name: 'Who wears the jackets today' });
    expect(nav.contains(startBtn())).toBe(true); expect(nav.contains(group)).toBe(true); expect(nav.contains(screen.getByRole('button', { name: 'Mute alarms' }))).toBe(true);
    expect(group.className).not.toContain('absolute'); expect(screen.getByTestId('audio-bar').contains(startBtn())).toBe(true);
  });
  it('there is no row under the header while there is no message', () => {
    const h = host([]); live(false); render(<Shell {...deps()} gate={mkGate(h.fetchFn)} fetchFn={h.fetchFn} />);
    expect(screen.queryByTestId('audio-notices')).toBeNull();
  });
});

describe('Mute alarms is in the top strip', () => {
  it('sits in the header beside Sessions, Settings, End shift and Log out, and not on the sound bar', () => {
    const h = host([]); live(false); render(<Shell {...deps()} controller={{ start: vi.fn(), login: vi.fn(), logout: vi.fn() }} gate={mkGate(h.fetchFn)} fetchFn={h.fetchFn} />);
    const mute = screen.getByRole('button', { name: 'Mute alarms' }), nav = screen.getByRole('navigation', { name: 'Session' });
    expect(nav.contains(mute)).toBe(true); expect(nav.contains(screen.getByRole('button', { name: 'Sessions' }))).toBe(true); expect(nav.contains(screen.getByRole('button', { name: 'Log out' }))).toBe(true);
    expect(within(screen.getByTestId('audio-bar')).queryByRole('button', { name: 'Mute alarms' })).toBeNull();
  });
  it('still asks first, mutes the host and shows Unmute in the top strip', async () => {
    const h = host([]); live(false); render(<Shell {...deps()} gate={mkGate(h.fetchFn)} fetchFn={h.fetchFn} />);
    fireEvent.click(screen.getByRole('button', { name: 'Mute alarms' })); expect(screen.getByRole('group', { name: 'Confirm mute' }).textContent).toContain('Mute all alarms?');
    expect(screen.getByRole('group', { name: 'Confirm mute' }).className).toContain('absolute'); expect(screen.getByRole('button', { name: 'Mute alarms' })).toBeTruthy(); // floats under the button: the top bar does not grow
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Yes, mute' })); });
    expect(screen.getByRole('navigation', { name: 'Session' }).contains(screen.getByRole('button', { name: 'Unmute' }))).toBe(true); expect(h.calls).toContain('POST /api/audio/mute');
  });
});
