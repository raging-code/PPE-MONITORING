// Start monitoring gate (design 3.7, 3.9, 3.12; ADR 0083). Browser audio needs a user gesture, so the audio engine is created inside the Start monitoring click
// (there is no separate Test sound step any more) and one short beep plays as it starts. Start monitoring unlocks the siren, takes the audio-owner Web Lock and the
// screen wake lock. The host alarm never depends on any of this. Every outside thing is a port, so the logic is tested without a browser.
import { createStore, type StoreApi } from 'zustand/vanilla';
import { getHostMute, postHostMute, postSessionStart, type ActionResult, type Api, type HostMuteBody } from '../api/actions.ts';
import { audioStore, type AudioCtxLike, type AudioState } from './siren.ts';

export const LOCK_NAME = 'ppe-siren-owner';
export const TEST_TONE_HZ = 880, TEST_TONE_S = 0.4; // ADR 0020 (Proposed): no design value; the host beep and siren have their own files

export interface GateCtx extends AudioCtxLike { state?: string; resume?(): Promise<void> }
export interface SentinelLike { released?: boolean; release?(): Promise<void>; addEventListener(type: 'release', f: () => void): void }
export interface LocksLike {
  request(name: string, opts: { ifAvailable: true }, cb: (lock: unknown) => Promise<void>): Promise<unknown>;
  request(name: string, cb: (lock: unknown) => Promise<void>): Promise<unknown>;
}
export interface GatePorts {
  api: Api;
  makeCtx(): GateCtx;
  locks?: LocksLike; // absent: one tab is assumed
  wake?: { request(type: 'screen'): Promise<SentinelLike> }; // absent: the screen may sleep
  visibility?: { hidden(): boolean; onChange(f: () => void): void };
}

// owner: none = not asked yet, me = this tab plays, other = another tab plays, lost = the owner closed and this tab may take over by a click
export type Owner = 'none' | 'me' | 'other' | 'lost';
export interface GateState { started: boolean; hostOn: boolean; owner: Owner; running: boolean; wakeLost: boolean; hiddenReturn: boolean; msg: string | null; muted: boolean; hostMuted: boolean; muteEndsAt: number | null; muteMsg: string | null }
export const gateStore = createStore<GateState>(() => ({ started: false, hostOn: false, owner: 'none', running: false, wakeLost: false, hiddenReturn: false, msg: null, muted: false, hostMuted: false, muteEndsAt: null, muteMsg: null }));

// S7-9 (ADR 0079): 'muted' is shown only once the siren would otherwise be on, so a quiet screen before Start monitoring never says "Muted".
export type SirenView = 'locked' | 'on' | 'off' | 'other' | 'muted';
export const sirenView = (g: GateState): SirenView => (!g.started ? 'locked' : g.owner === 'other' ? 'other' : g.owner !== 'me' || !g.running ? 'off' : g.muted ? 'muted' : 'on');

const startMsg = (r: ActionResult<unknown>): string | null => {
  switch (r.kind) {
    case 'ok': return null;
    case 'auth': return 'Not signed in. Log in again.';
    case 'retry': case 'conflict': return 'The host did not accept the start yet. The host alarm still sounds. Click Start monitoring again.';
    default: return 'Start monitoring was not accepted by the host.';
  }
};

// S7-12 (ADR 0082): what the screen says when the host did not take a mute or an unmute. The host alarm is the primary alarm, so a refused mute is said plainly: it still sounds.
const hostMuteMsg = (want: boolean, r: ActionResult<HostMuteBody>): string | null => {
  if (r.kind === 'ok') return null;
  if (!want) return 'The host alarm may still be muted. Click Unmute again.';
  if (r.kind === 'auth') return 'Not signed in. Log in again. The host alarm still sounds.';
  if (r.kind === 'gone') return 'This host cannot mute its alarm yet: update the host. The host alarm still sounds.';
  return 'The host did not accept the mute. The host alarm still sounds. Click Mute again.';
};

export function createGate(p: GatePorts, o: { store?: StoreApi<GateState>; audio?: StoreApi<AudioState> } = {}) {
  const store = o.store ?? gateStore, audio = o.audio ?? audioStore;
  let ctx: GateCtx | null = null, hold: (() => void) | null = null, sentinel: SentinelLike | null = null, wasHidden = false, starting = false, sending = 0; // sending: mute requests on their way
  const set = (x: Partial<GateState>) => store.setState(x);
  // Audio counts as unlocked only while this tab owns the siren and the browser is really running its audio clock.
  const sync = () => {
    store.setState({ running: !!ctx && (ctx.state === undefined || ctx.state === 'running') });
    const g = store.getState();
    audio.setState({ ctx, unlocked: g.started && g.owner === 'me' && g.running && !g.muted });
  };
  const holder = () => new Promise<void>((res) => { hold = res; });
  const takeLock = (): Promise<Owner> => {
    const l = p.locks;
    if (!l) return Promise.resolve('me');
    return new Promise((resolve) => {
      void l.request(LOCK_NAME, { ifAvailable: true }, (lock) => {
        if (lock) { resolve('me'); return holder(); }
        resolve('other');
        void l.request(LOCK_NAME, () => { set({ owner: 'lost' }); sync(); return holder(); }); // queued: runs when the owner closes
        return Promise.resolve();
      });
    });
  };
  const acquireWake = async () => {
    if (sentinel && sentinel.released === false) return;
    try {
      if (!p.wake) throw new Error('no wake lock');
      const s = await p.wake.request('screen');
      sentinel = s; s.addEventListener('release', () => set({ wakeLost: true }));
      set({ wakeLost: false });
    } catch { set({ wakeLost: true }); }
  };
  // The audio engine is made inside a click (Start monitoring or SIREN OFF), before the first await, so the browser counts it as a user gesture.
  // A browser with no audio engine leaves ctx empty: the bar then shows SIREN OFF and the next click tries again.
  const ensureCtx = () => { if (!ctx) { try { ctx = p.makeCtx(); } catch { /* no audio here: SIREN OFF shows */ } } };
  // The start beep: the old test tone, played once so the operator hears that the speakers and the volume work. A courtesy only: it never blocks the start.
  const beep = () => {
    try {
      if (!ctx) return;
      const rate = ctx.sampleRate, n = Math.round(rate * TEST_TONE_S), buf = ctx.createBuffer(1, n, rate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = 0.3 * Math.sin((2 * Math.PI * TEST_TONE_HZ * i) / rate);
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = false; src.connect(ctx.destination); src.start();
    } catch { /* silent */ }
  };
  p.visibility?.onChange(() => {
    if (p.visibility?.hidden()) { wasHidden = true; return; }
    if (wasHidden) set({ hiddenReturn: true }); // 3.7: shown on return, whatever the length
    wasHidden = false;
    if (store.getState().started) void acquireWake(); // 3.7: re-acquired each time the tab becomes visible
    api.check();
  });
  const api = {
    store,
    // Start monitoring is one click: no Test sound first (ADR 0083). Unlock first, tell the host second: the browser siren is for the day the host is dead, so it must not wait for the host.
    // The beep plays once, when this tab first takes the siren, and not while muted.
    async startMonitoring(): Promise<'busy' | ActionResult<unknown>['kind']> {
      if (starting) return 'busy';
      starting = true;
      try {
        set({ started: true, msg: null });
        ensureCtx();
        try { await ctx?.resume?.(); } catch { /* sync() shows SIREN OFF */ }
        const had = store.getState().owner === 'me';
        if (!had) set({ owner: await takeLock() });
        sync();
        if (!had && store.getState().owner === 'me' && !store.getState().muted) beep();
        void acquireWake();
        const r = await postSessionStart(p.api);
        set({ msg: startMsg(r), ...(r.kind === 'ok' ? { hostOn: true } : {}) });
        return r.kind;
      } finally { starting = false; }
    },
    // The SIREN OFF click: resume the audio clock and, if the old owner closed, take the siren over.
    async enable(): Promise<void> {
      ensureCtx();
      try { await ctx?.resume?.(); } catch { /* still off */ }
      if (store.getState().owner === 'lost') set({ owner: 'me' });
      sync();
    },
    // S7-9 (ADR 0079): Mute stops the browser siren sounding, for testing or a quiet moment, without giving up the audio-owner lock or ending Start monitoring.
    // The UI asks to confirm before calling this; the gate itself does not ask, so it stays testable without a dialog.
    // S7-12: Mute now also asks the HOST to mute its alarm (laptop speaker) for at most 15 minutes. The page goes quiet at once; the host answer (or its refusal) follows in muteMsg.
    mute(): void { set({ muted: true, muteMsg: null }); sync(); void api.sendMute(true); },
    unmute(): void { set({ muted: false, muteMsg: null }); sync(); void api.sendMute(false); },
    async sendMute(want: boolean): Promise<void> {
      sending++;
      try {
        const r = await postHostMute(p.api, want);
        const known = r.kind === 'ok' && typeof r.body.muted === 'boolean';
        if (known) set({ hostMuted: r.body.muted, muteEndsAt: r.body.muted ? Date.now() + (Number(r.body.seconds_left) || 0) * 1000 : null });
        set({ muteMsg: hostMuteMsg(want, r) ?? (want && known && !r.body.muted ? 'The host has no alarm sound to mute.' : null) });
      } finally { sending--; }
    },
    // Read the host's mute: every screen agrees, a mute that ran out on the host (15 minutes) is lifted here too, and a mute pressed on another screen is followed.
    // A host that cannot answer changes nothing.
    async syncMute(): Promise<void> {
      const r = await getHostMute(p.api);
      if (r.kind !== 'ok' || typeof r.body.muted !== 'boolean' || sending > 0) return; // an answer that crossed a mute request on its way is old
      const was = store.getState();
      if (r.body.muted) set({ hostMuted: true, muted: true, muteMsg: null, muteEndsAt: Date.now() + (Number(r.body.seconds_left) || 0) * 1000 });
      else set({ hostMuted: false, muteEndsAt: null, ...(was.hostMuted && was.muted ? { muted: false } : {}) });
      sync();
    },
    // Called every second from the data tick: has the browser suspended or blocked audio?
    check(): void {
      sync();
      const g = store.getState();
      if (g.started && g.owner === 'me' && !g.running) void ctx?.resume?.().then(sync, () => undefined);
    },
    dismissHidden(): void { set({ hiddenReturn: false }); },
    release(): void { hold?.(); hold = null; set({ owner: 'none' }); sync(); },
    // ADR 0085: End shift ends monitoring on the host. This tab hands back the siren, the audio-owner lock and the screen lock and shows Start monitoring again for the new shift.
    // The host's mute is the host's: it is left as it is.
    endShift(): void {
      hold?.(); hold = null;
      const s = sentinel; sentinel = null;
      try { void s?.release?.()?.catch(() => undefined); } catch { /* already released */ }
      set({ started: false, hostOn: false, owner: 'none', wakeLost: false, hiddenReturn: false, msg: null }); sync();
    },
  };
  return api;
}
export type Gate = ReturnType<typeof createGate>;
